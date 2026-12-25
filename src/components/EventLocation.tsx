import type { ReactNode } from "react";
import { MapPin } from "lucide-react";

/** Where an event is, with an optional control beside it. Shows nothing when there is neither. */
export function EventLocation({
  location,
  className = "text-muted-foreground",
  children,
}: {
  location: string | null | undefined;
  className?: string;
  children?: ReactNode;
}) {
  if (!location && !children) return null;
  return (
    <div className={`mt-1 flex items-center gap-1.5 text-sm ${className}`}>
      {location && (
        <span className="inline-flex min-w-0 items-start gap-1.5">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="sr-only">Location: </span>
          <span className="min-w-0 break-words">{location}</span>
        </span>
      )}
      {children}
    </div>
  );
}
