from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_current_user_id, get_optional_user_id
from app.db.models import Feedback, FeedbackVote, FeedbackComment, FeedbackStatus, Profile
from app.schemas.feedback import (
    FeedbackCreate, FeedbackUpdate, FeedbackResponse,
    FeedbackVoteRequest, FeedbackCommentCreate, FeedbackCommentResponse
)

router = APIRouter(prefix="/feedback", tags=["Feedback"])


@router.post("", response_model=FeedbackResponse, status_code=status.HTTP_201_CREATED)
async def create_feedback(
    data: FeedbackCreate,
    user_id: Optional[str] = Depends(get_optional_user_id),
    db: Session = Depends(get_db),
):
    """Submit feedback (bug, feature request, improvement)."""
    feedback = Feedback(
        user_id=UUID(user_id) if user_id else None,
        title=data.title,
        description=data.description,
        category=data.category,
        is_public=data.is_public,
        status=FeedbackStatus.OPEN,
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)

    return FeedbackResponse(
        id=feedback.id,
        user_id=feedback.user_id,
        title=feedback.title,
        description=feedback.description,
        category=feedback.category,
        status=feedback.status,
        votes=feedback.votes,
        is_public=feedback.is_public,
        created_at=feedback.created_at,
        user_name=None,
        user_avatar=None,
        has_voted=False,
    )


@router.get("", response_model=List[FeedbackResponse])
async def list_feedback(
    category: Optional[str] = None,
    status_filter: Optional[str] = None,
    public_only: bool = True,
    limit: int = 20,
    offset: int = 0,
    user_id: Optional[str] = Depends(get_optional_user_id),
    db: Session = Depends(get_db),
):
    """List feedback items."""
    query = db.query(Feedback)

    if public_only:
        query = query.filter(Feedback.is_public == True)

    if category:
        query = query.filter(Feedback.category == category)

    if status_filter:
        query = query.filter(Feedback.status == status_filter)

    # Order by votes desc, then created_at desc
    feedback_items = query.order_by(
        Feedback.votes.desc(),
        Feedback.created_at.desc()
    ).offset(offset).limit(limit).all()

    # Check if current user voted
    user_votes = set()
    if user_id:
        votes = db.query(FeedbackVote.feedback_id).filter(
            FeedbackVote.user_id == UUID(user_id)
        ).all()
        user_votes = {v[0] for v in votes}

    results = []
    for f in feedback_items:
        user = db.query(Profile).filter(Profile.id == f.user_id).first() if f.user_id else None
        results.append(FeedbackResponse(
            id=f.id,
            user_id=f.user_id,
            title=f.title,
            description=f.description,
            category=f.category,
            status=f.status,
            votes=f.votes,
            is_public=f.is_public,
            created_at=f.created_at,
            user_name=user.full_name if user else "Anonymous",
            user_avatar=None,
            has_voted=f.id in user_votes,
        ))

    return results


@router.get("/{feedback_id}", response_model=FeedbackResponse)
async def get_feedback(
    feedback_id: UUID,
    user_id: Optional[str] = Depends(get_optional_user_id),
    db: Session = Depends(get_db),
):
    """Get a specific feedback item with comments."""
    feedback = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if not feedback:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Feedback not found"
        )

    if not feedback.is_public and (not user_id or feedback.user_id != UUID(user_id)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view this feedback"
        )

    user = db.query(Profile).filter(Profile.id == feedback.user_id).first() if feedback.user_id else None

    # Check vote
    has_voted = False
    if user_id:
        vote = db.query(FeedbackVote).filter(
            FeedbackVote.feedback_id == feedback_id,
            FeedbackVote.user_id == UUID(user_id)
        ).first()
        has_voted = vote is not None

    return FeedbackResponse(
        id=feedback.id,
        user_id=feedback.user_id,
        title=feedback.title,
        description=feedback.description,
        category=feedback.category,
        status=feedback.status,
        votes=feedback.votes,
        is_public=feedback.is_public,
        created_at=feedback.created_at,
        user_name=user.full_name if user else "Anonymous",
        user_avatar=None,
        has_voted=has_voted,
    )


@router.patch("/{feedback_id}", response_model=FeedbackResponse)
async def update_feedback(
    feedback_id: UUID,
    data: FeedbackUpdate,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Update feedback (owner or admin)."""
    feedback = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if not feedback:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Feedback not found"
        )

    # Only owner can update (or admin in future)
    if feedback.user_id != UUID(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to update this feedback"
        )

    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(feedback, field, value)

    db.commit()
    db.refresh(feedback)

    owner = db.query(Profile).filter(Profile.id == feedback.user_id).first() if feedback.user_id else None

    return FeedbackResponse(
        id=feedback.id,
        user_id=feedback.user_id,
        title=feedback.title,
        description=feedback.description,
        category=feedback.category,
        status=feedback.status,
        votes=feedback.votes,
        is_public=feedback.is_public,
        created_at=feedback.created_at,
        user_name=owner.full_name if owner else "Anonymous",
        user_avatar=None,
        has_voted=False,
    )


@router.post("/{feedback_id}/vote")
async def vote_feedback(
    feedback_id: UUID,
    user_id: str = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """Vote on feedback."""
    feedback = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if not feedback:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Feedback not found"
        )

    # Check if already voted
    existing_vote = db.query(FeedbackVote).filter(
        FeedbackVote.feedback_id == feedback_id,
        FeedbackVote.user_id == UUID(user_id)
    ).first()

    if existing_vote:
        # Remove vote
        db.delete(existing_vote)
        feedback.votes -= 1
        db.commit()
        return {"voted": False, "votes": feedback.votes}

    # Add vote
    vote = FeedbackVote(
        feedback_id=feedback_id,
        user_id=UUID(user_id),
    )
    db.add(vote)
    feedback.votes += 1
    db.commit()

    return {"voted": True, "votes": feedback.votes}


@router.post("/{feedback_id}/comments", response_model=FeedbackCommentResponse, status_code=status.HTTP_201_CREATED)
async def add_comment(
    feedback_id: UUID,
    data: FeedbackCommentCreate,
    user_id: Optional[str] = Depends(get_optional_user_id),
    db: Session = Depends(get_db),
):
    """Add a comment to feedback."""
    feedback = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if not feedback:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Feedback not found"
        )

    comment = FeedbackComment(
        feedback_id=feedback_id,
        user_id=UUID(user_id) if user_id else None,
        content=data.content,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)

    user = db.query(Profile).filter(Profile.id == comment.user_id).first() if comment.user_id else None

    return FeedbackCommentResponse(
        id=comment.id,
        feedback_id=comment.feedback_id,
        user_id=comment.user_id,
        content=comment.content,
        created_at=comment.created_at,
        user_name=user.full_name if user else "Anonymous",
        user_avatar=None,
    )


@router.get("/{feedback_id}/comments", response_model=List[FeedbackCommentResponse])
async def get_comments(
    feedback_id: UUID,
    db: Session = Depends(get_db),
):
    """Get comments for a feedback item."""
    comments = db.query(FeedbackComment).filter(
        FeedbackComment.feedback_id == feedback_id
    ).order_by(FeedbackComment.created_at).all()

    results = []
    for c in comments:
        user = db.query(Profile).filter(Profile.id == c.user_id).first() if c.user_id else None
        results.append(FeedbackCommentResponse(
            id=c.id,
            feedback_id=c.feedback_id,
            user_id=c.user_id,
            content=c.content,
            created_at=c.created_at,
            user_name=user.full_name if user else "Anonymous",
            user_avatar=None,
        ))

    return results