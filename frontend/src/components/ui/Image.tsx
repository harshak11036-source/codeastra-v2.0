import * as React from "react";
import { cn } from "@/lib/utils";
import { Badge } from "./Badge";

export interface ImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt: string;
  fallback?: string;
  placeholder?: "blur" | "skeleton" | "color" | "none";
  priority?: boolean;
  sizes?: string;
  quality?: number;
  width?: number;
  height?: number;
  objectFit?: "cover" | "contain" | "fill" | "none" | "scale-down";
  rounded?: "none" | "sm" | "md" | "lg" | "xl" | "2xl" | "full";
  loading?: "lazy" | "eager";
  onLoad?: () => void;
  onError?: () => void;
}

export function Image({
  src,
  alt,
  fallback,
  placeholder = "skeleton",
  priority = false,
  sizes,
  quality = 85,
  width,
  height,
  objectFit = "cover",
  rounded = "md",
  loading = "lazy",
  onLoad,
  onError,
  className,
  style,
  ...props
}: ImageProps) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);
  const [currentSrc, setCurrentSrc] = React.useState(src);

  const handleLoad = () => {
    setIsLoading(false);
    onLoad?.();
  };

  const handleError = () => {
    if (fallback && currentSrc !== fallback) {
      setCurrentSrc(fallback);
      return;
    }
    setHasError(true);
    setIsLoading(false);
    onError?.();
  };

  const roundedClasses = {
    none: "rounded-none",
    sm: "rounded-sm",
    md: "rounded-md",
    lg: "rounded-lg",
    xl: "rounded-xl",
    "2xl": "rounded-2xl",
    full: "rounded-full",
  };

  const objectFitClasses = {
    cover: "object-cover",
    contain: "object-contain",
    fill: "object-fill",
    none: "object-none",
    "scale-down": "object-scale-down",
  };

  const renderPlaceholder = () => {
    if (placeholder === "skeleton") {
      return (
        <div
          className={cn("skeleton", roundedClasses[rounded])}
          style={{
            width: width ? `${width}px` : "100%",
            height: height ? `${height}px` : "100%",
            minHeight: height ? `${height}px` : "200px",
          }}
          aria-hidden="true"
        />
      );
    }

    if (placeholder === "blur" && src) {
      return (
        <div
          className={cn("img-placeholder", roundedClasses[rounded], objectFitClasses[objectFit])}
          style={{
            width: width ? `${width}px` : "100%",
            height: height ? `${height}px` : "100%",
            minHeight: height ? `${height}px` : "200px",
            backgroundImage: `url(${src})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(20px)",
            transform: "scale(1.1)",
          }}
          aria-hidden="true"
        />
      );
    }

    return (
      <div
        className={cn("img-placeholder", roundedClasses[rounded], objectFitClasses[objectFit])}
        style={{
          width: width ? `${width}px` : "100%",
          height: height ? `${height}px` : "100%",
          minHeight: height ? `${height}px` : "200px",
        }}
        aria-hidden="true"
      />
    );
  };

  const renderError = () => (
    <div
      className={cn("img-placeholder", roundedClasses[rounded], objectFitClasses[objectFit], "flex flex-col items-center justify-center p-4 text-center")}
      style={{
        width: width ? `${width}px` : "100%",
        height: height ? `${height}px` : "100%",
        minHeight: height ? `${height}px` : "200px",
      }}
      role="img"
      aria-label={`Failed to load image: ${alt}`}
    >
      <svg
        width="48"
        height="48"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-slate-300 mb-2"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
      <span className="text-xs text-slate-500">Image unavailable</span>
    </div>
  );

  if (hasError) {
    return renderError();
  }

  return (
    <div
      className={cn("relative overflow-hidden", roundedClasses[rounded], className)}
      style={style}
    >
      {isLoading && placeholder !== "none" && renderPlaceholder()}

      <img
        ref={(el) => {
          if (el && isLoading && el.complete) {
            setIsLoading(false);
          }
        }}
        src={currentSrc}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        loading={priority ? "eager" : loading}
        style={{
          width: "100%",
          height: "100%",
          minHeight: height ? `${height}px` : undefined,
          objectFit,
          opacity: isLoading ? 0 : 1,
          transition: "opacity 300ms ease",
          ...style,
        }}
        onLoad={handleLoad}
        onError={handleError}
        {...props}
      />
    </div>
  );
}

/* ========================================
   Background Image Component
   ======================================== */

export interface BackgroundImageProps {
  src: string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  overlay?: boolean;
  overlayOpacity?: number;
  placeholder?: "blur" | "skeleton" | "color";
}

export function BackgroundImage({
  src,
  alt,
  className,
  style,
  children,
  overlay = false,
  overlayOpacity = 0.5,
  placeholder = "color",
}: BackgroundImageProps) {
  const [isLoaded, setIsLoaded] = React.useState(false);

  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{
        backgroundImage: isLoaded ? `url(${src})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        ...style,
      }}
    >
      {!isLoaded && placeholder === "skeleton" && (
        <div className="skeleton absolute inset-0" aria-hidden="true" />
      )}

      {!isLoaded && placeholder === "blur" && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${src})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(20px)",
            transform: "scale(1.1)",
          }}
          aria-hidden="true"
        />
      )}

      {!isLoaded && placeholder === "color" && (
        <div className="absolute inset-0 bg-slate-100" aria-hidden="true" />
      )}

      {overlay && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(15, 23, 42, ${overlayOpacity})`,
          }}
          aria-hidden="true"
        />
      )}

      <img
        src={src}
        alt={alt || ""}
        aria-hidden="true"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: isLoaded ? 1 : 0,
          transition: "opacity 500ms ease",
        }}
        onLoad={() => setIsLoaded(true)}
      />

      {children && (
        <div className="relative z-10" style={{ minHeight: "100%" }}>
          {children}
        </div>
      )}
    </div>
  );
}

/* ========================================
   Avatar Image Component
   ======================================== */

export interface AvatarImageProps extends Omit<ImageProps, "rounded"> {
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  name?: string;
  status?: "online" | "offline" | "busy" | "away";
}

const sizeClasses = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-16 h-16 text-lg",
  "2xl": "w-24 h-24 text-xl",
};

const statusColors = {
  online: "bg-emerald-500",
  offline: "bg-slate-400",
  busy: "bg-red-500",
  away: "bg-amber-500",
};

export function AvatarImage({
  src,
  alt,
  fallback,
  size = "md",
  name,
  status,
  className,
  ...props
}: AvatarImageProps) {
  const [hasError, setHasError] = React.useState(false);

  const initials = name
    ? name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "?";

  const bgColor = name
    ? `hsl(${name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % 360}, 70%, 55%)`
    : "var(--color-brand-600)";

  return (
    <div className={cn("relative inline-flex", className)}>
      <Image
        src={src}
        alt={alt || name || "Avatar"}
        fallback={fallback}
        width={parseInt(sizeClasses[size]) * 4}
        height={parseInt(sizeClasses[size]) * 4}
        rounded="full"
        objectFit="cover"
        className={cn("avatar", sizeClasses[size], hasError && "bg-[var(--color-brand-100)] text-[var(--color-brand-700)]")}
        style={{
          backgroundColor: hasError ? bgColor : undefined,
          color: hasError ? "white" : undefined,
        }}
        onError={() => setHasError(true)}
        {...props}
      >
        {hasError && <span aria-hidden="true">{initials}</span>}
      </Image>

      {status && (
        <span
          className={cn(
            "absolute bottom-0 right-0 border-2 border-white rounded-full",
            statusColors[status],
            size === "xs" && "w-2 h-2",
            size === "sm" && "w-2.5 h-2.5",
            size === "md" && "w-3 h-3",
            size === "lg" && "w-3.5 h-3.5",
            size === "xl" && "w-4 h-4",
            size === "2xl" && "w-5 h-5",
          )}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  );
}

/* ========================================
   Logo Cloud Item
   ======================================== */

export interface LogoCloudItemProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  grayscale?: boolean;
}

export function LogoCloudItem({
  src,
  alt,
  width,
  height,
  className,
  grayscale = true,
}: LogoCloudItemProps) {
  return (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      className={cn(
        "transition-all duration-300",
        grayscale && "grayscale hover:grayscale-0 opacity-60 hover:opacity-100",
        className,
      )}
      loading="lazy"
      style={{
        maxWidth: width ? `${width}px` : "120px",
        maxHeight: height ? `${height}px` : "32px",
        objectFit: "contain",
      }}
    />
  );
}

/* ========================================
   Hero Image Component
   ======================================== */

export interface HeroImageProps {
  src: string;
  alt: string;
  className?: string;
  placeholder?: "blur" | "skeleton" | "color";
  priority?: boolean;
}

export function HeroImage({
  src,
  alt,
  className,
  placeholder = "blur",
  priority = true,
}: HeroImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      priority={priority}
      placeholder={placeholder}
      className={cn(
        "w-full h-auto rounded-2xl shadow-2xl",
        className,
      )}
      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 90vw, 80vw"
      quality={90}
    />
  );
}

/* ========================================
   Feature Illustration
   ======================================== */

export interface FeatureIllustrationProps {
  icon?: React.ReactNode;
  iconBg?: "brand" | "emerald" | "warning" | "error" | "purple" | "pink";
  className?: string;
}

export function FeatureIllustration({
  icon,
  iconBg = "brand",
  className,
}: FeatureIllustrationProps) {
  const bgClasses = {
    brand: "bg-brand-50 text-brand-600 hover:bg-brand-600 hover:text-white",
    emerald: "bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white",
    warning: "bg-warning-50 text-warning hover:bg-warning hover:text-white",
    error: "bg-error-50 text-error hover:bg-error hover:text-white",
    purple: "bg-purple-50 text-purple-600 hover:bg-purple-600 hover:text-white",
    pink: "bg-pink-50 text-pink-600 hover:bg-pink-600 hover:text-white",
  };

  return (
    <div
      className={cn(
        "icon-wrapper transition-all duration-300 group-hover:scale-105",
        bgClasses[iconBg],
        className,
      )}
      aria-hidden="true"
    >
      {icon || (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M9 9h6v6H9z" />
        </svg>
      )}
    </div>
  );
}
/* ========================================
   Requirement Tag
   ======================================== */

const requirementTypeLabels: Record<string, string> = {
  feature: "Feature",
  constraint: "Constraint",
  deadline: "Deadline",
  responsibility: "Responsibility",
  budget: "Budget",
  deliverable: "Deliverable",
};

const requirementTypeVariants: Record<string, "default" | "primary" | "accent" | "success" | "warning" | "error"> = {
  feature: "accent",
  constraint: "primary",
  deadline: "warning",
  responsibility: "success",
  budget: "default",
  deliverable: "error",
};

export interface RequirementTagProps {
  type: "feature" | "constraint" | "deadline" | "responsibility" | "budget" | "deliverable";
  children: React.ReactNode;
  className?: string;
}

export function RequirementTag({ type, children, className }: RequirementTagProps) {
  return (
    <Badge variant={requirementTypeVariants[type]} className={cn("text-xs", className)}>
      {requirementTypeLabels[type]}: {children}
    </Badge>
  );
}
