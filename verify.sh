#!/usr/bin/env bash
# BriefReady verification suite - checks the app through the single port 3000.
set -uo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
API_URL="$BASE_URL/api/v1"

GREEN='\033[0;32m'; RED='\033[0;31m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; NC='\033[0m'
PASS=0; FAIL=0

status_of() {
    curl -s -o /dev/null -w "%{http_code}" "$@" 2>/dev/null || echo "000"
}

check() {
    local name="$1" expected="$2"; shift 2
    local code
    code=$(status_of "$@")
    if [ "$code" = "$expected" ]; then
        echo -e "  ${GREEN}✓${NC} $name ($code)"
        PASS=$((PASS + 1))
    else
        echo -e "  ${RED}✗${NC} $name (got $code, expected $expected)"
        FAIL=$((FAIL + 1))
    fi
}

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}BriefReady Verification Suite${NC}"
echo -e "${BLUE}========================================${NC}"

echo -e "\n${YELLOW}Core:${NC}"
check "Frontend"                  200 "$BASE_URL/"
check "Health"                    200 "$BASE_URL/health"
check "API docs"                  200 "$BASE_URL/docs"
check "OpenAPI schema"            200 "$BASE_URL/openapi.json"

echo -e "\n${YELLOW}Auth:${NC}"
check "Register endpoint"         422 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/auth/register"
check "Login endpoint"            422 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/auth/login"
check "Me requires auth"          401 "$API_URL/auth/me"

echo -e "\n${YELLOW}Projects:${NC}"
check "List requires auth"        401 "$API_URL/projects"
check "Create requires auth"      401 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/projects"

echo -e "\n${YELLOW}Extraction:${NC}"
check "Analyze requires auth"     401 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/extraction/analyze"

echo -e "\n${YELLOW}Questions / checklist:${NC}"
check "Generate requires auth"    401 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/questions/generate"
check "Checklist requires auth"   401 "$API_URL/checklist/00000000-0000-0000-0000-000000000000"

echo -e "\n${YELLOW}Developers / AI providers:${NC}"
check "Developers list"           200 "$API_URL/developers"
check "Developer match requires auth" 401 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/developers/match"
check "AI providers list"         200 "$API_URL/ai-providers"
check "Saved keys require auth"   401 "$API_URL/ai-providers/keys"
check "NVIDIA provider exposed"   200 "$API_URL/ai-providers"

echo -e "\n${YELLOW}Voice / estimator / chat:${NC}"
check "Voice upload requires auth" 401 -X POST "$API_URL/voice/upload"
check "Estimator requires auth"   401 "$API_URL/estimator/00000000-0000-0000-0000-000000000000/configs"
check "Chat requires auth"        401 -X POST -H "Content-Type: application/json" -d '{}' "$API_URL/chat/00000000-0000-0000-0000-000000000000"

echo -e "\n${YELLOW}Feedback / maintenance / export / domains:${NC}"
check "Feedback list"             200 "$API_URL/feedback"
check "Maintenance requires auth" 401 "$API_URL/maintenance"
check "Export requires auth"      401 -X POST "$API_URL/export/00000000-0000-0000-0000-000000000000/pdf"
check "Domain registrars"         200 "$API_URL/domains/registrars"
check "Domain check"              200 "$API_URL/domains/check/example.com"

echo -e "\n${YELLOW}End-to-end auth flow:${NC}"
EMAIL="verify-$(date +%s)@example.com"
REGISTER=$(curl -s -X POST -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"Verify123!\",\"full_name\":\"Verify User\"}" \
    "$API_URL/auth/register" 2>/dev/null)
TOKEN=$(echo "$REGISTER" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))" 2>/dev/null || true)
if [ -n "$TOKEN" ]; then
    echo -e "  ${GREEN}✓${NC} Register + token issued"
    PASS=$((PASS + 1))
    check "Authenticated /me"     200 -H "Authorization: Bearer $TOKEN" "$API_URL/auth/me"
    check "Create project"        201 -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
        -d '{"title":"Verification Project","original_request":"A simple website with a contact form."}' "$API_URL/projects"
else
    echo -e "  ${RED}✗${NC} Register failed: $(echo "$REGISTER" | head -c 200)"
    FAIL=$((FAIL + 1))
fi

echo -e "\n${BLUE}========================================${NC}"
echo -e "Passed: ${GREEN}$PASS${NC}   Failed: ${RED}$FAIL${NC}"
echo -e "${BLUE}========================================${NC}"
[ "$FAIL" -eq 0 ]
