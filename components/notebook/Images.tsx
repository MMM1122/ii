"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";
import { useT, l, type L } from "@/lib/i18n";
import { IMAGE_TYPES } from "@/lib/notebook/backup";
import type { Activity, Attachment } from "@/lib/notebook/types";
import { loadImage, useNotebook } from "@/store/notebook";

/** Loads an image from the local database. SVG files are only ever shown through <img>, where scripts cannot run. */
function useImageUrl(id: string) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let made: string | null = null;
    let live = true;
    loadImage(id).then(
      (blob) => {
        if (!live) return;
        made = blob && URL.createObjectURL(blob);
        setUrl(made);
      },
      () => live && setUrl(null),
    );
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  return url;
}

export function Thumb({ image, onRemove }: { image: Attachment; onRemove?: () => void }) {
  const { t } = useT();
  const url = useImageUrl(image.id);
  const [asking, setAsking] = useState(false);
  const [large, setLarge] = useState(false);
  return (
    <li className={large ? "col-span-full" : ""}>
      <button type="button" onClick={() => setLarge((v) => !v)} aria-expanded={large} aria-label={t(l(`Image: ${image.name}`, `图片：${image.name}`))} className="block w-full overflow-hidden rounded-md border border-line bg-bg hover:border-line-strong">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob URL has nothing to optimise
          <img src={url} alt={image.name} className={large ? "max-h-[70vh] w-full object-contain" : "h-24 w-full object-cover"} />
        ) : (
          <span className="flex h-24 items-center justify-center px-2 text-[11.5px] text-faint">{url === null ? t(l("Image not found", "找不到图片")) : t(l("Loading…", "加载中…"))}</span>
        )}
      </button>
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-faint">
        <span className="truncate">{image.name}</span>
        {onRemove && (asking ? (
          <span className="flex shrink-0 gap-2">
            <button type="button" className="text-red hover:underline" onClick={onRemove}>{t(l("Remove", "移除"))}</button>
            <button type="button" className="hover:text-fg" onClick={() => setAsking(false)}>{t(l("Keep", "保留"))}</button>
          </span>
        ) : (
          <button type="button" className="shrink-0 hover:text-red" onClick={() => setAsking(true)}>{t(l("Remove…", "移除…"))}</button>
        ))}
      </div>
    </li>
  );
}

const ERRORS: Record<string, L> = {
  type: l("Choose a PNG, JPEG, GIF, WebP or SVG image.", "请选择 PNG、JPEG、GIF、WebP 或 SVG 图片。"),
  size: l("Images can be up to 8 MB each.", "每张图片最大 8 MB。"),
};

export function AddImageButton({ activity }: { activity: Activity }) {
  const { t } = useT();
  const addImage = useNotebook((s) => s.addImage);
  const ready = useNotebook((s) => s.status === "ready");
  const input = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<L | null>(null);
  const add = async (files: File[]) => {
    setError(null);
    for (const f of files) {
      try {
        await addImage(activity, f);
      } catch (e) {
        setError(ERRORS[e instanceof Error ? e.message : ""] ?? l("The image could not be saved. The browser may be out of space.", "图片无法保存，浏览器存储空间可能不足。"));
      }
    }
  };
  return (
    <>
      <Button size="sm" disabled={!ready} onClick={() => input.current?.click()}>{t(l("Attach image", "附加图片"))}</Button>
      <input ref={input} type="file" multiple accept={IMAGE_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label={t(l("Image files", "图片文件"))}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void add(files);
        }}
      />
      {error && <span role="status" className="w-full text-[12px] text-red">{t(error)}</span>}
    </>
  );
}
