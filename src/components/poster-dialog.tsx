"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Share2, X } from "lucide-react";
import { monthPoster } from "@/lib/poster";
import {
  drawPoster,
  POSTER_FONT,
  POSTER_SIZES,
  type PosterFormat,
} from "@/lib/poster-draw";
import { shiftMonth } from "@/lib/study-features";
import type { StudyRecord } from "@/lib/study";

const BLOOM_MS = 2600;
let font: Promise<void> | null = null;
// The title typeface is only downloaded once someone opens a poster. Without
// it the poster falls back to a serif already on the device.
function loadFont() {
  font ??= new FontFace(POSTER_FONT, "url(/fonts/yeseva-one-latin.woff2)")
    .load()
    .then(
      (face) => void document.fonts.add(face),
      () => {
        font = null;
      },
    );
  return font;
}

export default function PosterDialog({
  records,
  initialMonth,
  today,
  onClose,
}: {
  records: StudyRecord[];
  initialMonth: string;
  today: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [month, setMonth] = useState(initialMonth);
  const [format, setFormat] = useState<PosterFormat>("poster");
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState("");
  const poster = useMemo(
    () => monthPoster(records, month, today),
    [records, month, today],
  );
  const size = POSTER_SIZES[format];
  const empty = poster.total <= 0;
  const monthName = new Date(`${month}-01T00:00:00Z`).toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  // The flowers open one after another, then the finished picture replaces the
  // preview so that it can also be saved with a long press.
  useEffect(() => {
    let active = true;
    let frame = 0;
    let url = "";
    void loadFont().then(() => {
      const canvas = preview.current;
      if (!active || !canvas) return;
      const finish = () => {
        const full = document.createElement("canvas");
        full.width = size.width * size.scale;
        full.height = size.height * size.scale;
        drawPoster(full, poster, format);
        full.toBlob((blob) => {
          if (!active) return;
          if (!blob) {
            setError("Could not make the image. Try again.");
            return;
          }
          const file = new File([blob], `study-${month}-${format}.png`, {
            type: "image/png",
          });
          url = URL.createObjectURL(file);
          setImage({ file, url });
        }, "image/png");
      };
      if (
        empty ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        drawPoster(canvas, poster, format);
        if (!empty) finish();
        return;
      }
      let start = 0;
      const step = (now: number) => {
        start ||= now;
        const progress = Math.min(1, (now - start) / BLOOM_MS);
        drawPoster(canvas, poster, format, progress);
        if (progress < 1) frame = requestAnimationFrame(step);
        else finish();
      };
      frame = requestAnimationFrame(step);
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      if (url) URL.revokeObjectURL(url);
      setImage(null);
      setError("");
    };
  }, [poster, format, month, empty, size]);

  const shareable =
    image !== null && Boolean(navigator.canShare?.({ files: [image.file] }));

  return (
    <dialog
      ref={dialog}
      className="record-dialog poster-dialog"
      aria-labelledby="poster-title"
      onClose={onClose}
    >
      <div className="record-dialog-heading">
        <div className="poster-month">
          <button
            aria-label="Previous poster"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={18} />
          </button>
          <h2 id="poster-title" aria-live="polite">
            {monthName}
          </h2>
          <button
            aria-label="Next poster"
            disabled={month >= today.slice(0, 7)}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <button
          className="dialog-close"
          aria-label="Close poster"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </div>
      <div className={`poster-frame ${format}`}>
        <canvas
          key={format}
          ref={preview}
          width={size.width * 0.75}
          height={size.height * 0.75}
          aria-hidden
        />
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.url} alt={`Study poster for ${monthName}`} />
        )}
        {empty && <p>No records in {monthName}</p>}
      </div>
      <p className="poster-note">
        One flower a day, one petal for every 15 minutes, one leaf per record
      </p>
      <div className="period-tabs poster-formats">
        {(["poster", "wallpaper"] as const).map((value) => (
          <button
            key={value}
            aria-pressed={format === value}
            className={format === value ? "selected" : ""}
            onClick={() => setFormat(value)}
          >
            {value === "poster" ? "Poster" : "Phone wallpaper"}
          </button>
        ))}
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="poster-actions">
        <button
          className="primary"
          disabled={!image}
          onClick={() => {
            const link = document.createElement("a");
            link.href = image!.url;
            link.download = image!.file.name;
            link.click();
          }}
        >
          <Download size={16} />
          Save image
        </button>
        {shareable && (
          <button
            className="refresh-button"
            onClick={() => {
              navigator.share({ files: [image!.file] }).catch((e: Error) => {
                if (e.name !== "AbortError")
                  setError("Could not share. Save the image instead.");
              });
            }}
          >
            <Share2 size={16} />
            Share
          </button>
        )}
      </div>
    </dialog>
  );
}
