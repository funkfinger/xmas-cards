import React, { useCallback, useEffect, useRef, useState } from "react";
import TrackList from "./TrackList";
import {
  type AlbumData,
  coverOf,
  runtimeOf,
  shortTitle,
  streamLinksOf,
  volumeOf,
} from "../lib/albums";

interface AlbumGalleryProps {
  albums: AlbumData[];
}

const TILTS = [-2.5, 1.5, -1, 2.5, -1.8, 1];
const STICKERS = ["sticker--red", "sticker--green", "sticker--gold"];

const PlayIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 5v14l11-7z" />
  </svg>
);

const Chevron = ({ dir }: { dir: "left" | "right" }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
  </svg>
);

const AlbumGallery: React.FC<AlbumGalleryProps> = ({ albums }) => {
  const current = albums[0];
  const vault = albums.slice(1);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const coverBtnRef = useRef<HTMLButtonElement>(null);
  const zoomBtnRef = useRef<HTMLButtonElement>(null);

  const open = useCallback((index: number) => setOpenIndex(index), []);
  const close = useCallback(() => setOpenIndex(null), []);

  // Show / hide the native dialog to match state.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (openIndex !== null && !dialog.open) dialog.showModal();
    if (openIndex === null && dialog.open) dialog.close();
  }, [openIndex]);

  // Let static markup outside this island (the hero cover) open an album.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-open-album]");
      if (!el) return;
      const year = Number(el.dataset.openAlbum);
      const index = albums.findIndex((a) => a.yearId === year);
      if (index >= 0) {
        e.preventDefault();
        open(index);
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [albums, open]);

  // A different album (or closing the dialog) always starts un-zoomed and
  // scrolled to the top, so the year arrows stay in the same place.
  useEffect(() => {
    setZoomed(false);
    if (dialogRef.current) dialogRef.current.scrollTop = 0;
  }, [openIndex]);

  const zoomIn = () => {
    setZoomed(true);
    requestAnimationFrame(() => zoomBtnRef.current?.focus());
  };
  const zoomOut = () => {
    setZoomed(false);
    requestAnimationFrame(() => coverBtnRef.current?.focus());
  };

  const album = openIndex !== null ? albums[openIndex] : null;
  const newer = openIndex !== null && openIndex > 0 ? openIndex - 1 : null;
  const older = openIndex !== null && openIndex < albums.length - 1 ? openIndex + 1 : null;

  const onDialogKeyDown = (e: React.KeyboardEvent) => {
    if (zoomed) return;
    if (e.key === "ArrowLeft" && older !== null) setOpenIndex(older);
    if (e.key === "ArrowRight" && newer !== null) setOpenIndex(newer);
  };

  const currentLinks = streamLinksOf(current);

  return (
    <>
      {/* THIS YEAR */}
      <section className="this-year wrap" aria-labelledby="this-year-title">
        <div className="this-year__intro">
          <p className="eyebrow">{current.yearId} - #{volumeOf(current)}</p>
          <h2 id="this-year-title" className="display display--lg">{shortTitle(current)}</h2>
          <div className="btn-row">
            {currentLinks[0] && (
              <a className="btn btn--gold" href={currentLinks[0].href} target="_blank" rel="noreferrer">
                <PlayIcon /> Play on {currentLinks[0].label}
              </a>
            )}
            <button type="button" className="btn btn--pine" onClick={() => open(0)}>
              Open the liner notes
            </button>
          </div>
        </div>
        <div className="card this-year__tracks">
          <TrackList tracks={current.songs} />
        </div>
      </section>

      {/* THE VAULT */}
      <section className="vault wrap" aria-labelledby="vault-title">
        <div className="vault__head">
          <h2 id="vault-title" className="display display--lg">
            The Vault, {vault[vault.length - 1]?.yearId}–{vault[0]?.yearId}
          </h2>
        </div>

        <ul className="vault__grid">
          {vault.map((a, i) => (
            <li key={a.yearId}>
              <button
                type="button"
                className="tag"
                style={{ "--tilt": `${TILTS[i % TILTS.length]}deg` } as React.CSSProperties}
                onClick={() => open(i + 1)}
                aria-label={`${a.yearId}: ${shortTitle(a)} — show tracklist`}
              >
                <span className={`sticker ${STICKERS[i % STICKERS.length]}`}>{a.yearId}</span>
                <img src={coverOf(a)} alt="" width={250} height={250} loading="lazy" className="tag__cover" />
                <span className="tag__vol">Vol. {volumeOf(a)}</span>
                <span className="tag__title">{shortTitle(a)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* LINER NOTES */}
      <dialog
        ref={dialogRef}
        className="liner"
        aria-labelledby="liner-title"
        onClose={close}
        onCancel={(e) => {
          // Esc closes the enlarged cover first, then the dialog.
          if (zoomed) {
            e.preventDefault();
            zoomOut();
          }
        }}
        onKeyDown={onDialogKeyDown}
        onClick={(e) => {
          if (e.target === dialogRef.current) close();
        }}
      >
        {album && (
          <div className="liner__card">
            {zoomed && (
              <button
                ref={zoomBtnRef}
                type="button"
                className="liner__zoom"
                onClick={zoomOut}
                aria-label="Shrink cover art"
              >
                <img src={coverOf(album)} alt={`${shortTitle(album)} cover art`} />
              </button>
            )}

            <button type="button" className="liner__close" onClick={close} aria-label="Close liner notes">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>

            <div className="liner__side">
              <div className="liner__nav">
                <button type="button" className="round-btn" disabled={older === null}
                  onClick={() => older !== null && setOpenIndex(older)}
                  aria-label={older !== null ? `Previous year, ${albums[older].yearId}` : "No earlier year"}>
                  <Chevron dir="left" />
                </button>
                <span>{album.yearId}</span>
                <button type="button" className="round-btn" disabled={newer === null}
                  onClick={() => newer !== null && setOpenIndex(newer)}
                  aria-label={newer !== null ? `Next year, ${albums[newer].yearId}` : "No later year"}>
                  <Chevron dir="right" />
                </button>
              </div>
              <div className="liner__links">
                {streamLinksOf(album).map((l, i) => (
                  <a key={l.label} className={`btn ${i === 0 ? "btn--gold" : "btn--ghost"}`}
                    href={l.href} target="_blank" rel="noreferrer">
                    {i === 0 && <PlayIcon />} Play on {l.label}
                  </a>
                ))}
              </div>
              <button
                ref={coverBtnRef}
                type="button"
                className="polaroid polaroid--tilt polaroid--zoomable"
                onClick={zoomIn}
                aria-label={`Enlarge ${shortTitle(album)} cover art`}
              >
                <img src={coverOf(album)} alt="" className="polaroid__img" />
              </button>
              <p className="script script--gold">Vol. {volumeOf(album)} · Christmas {album.yearId}</p>
              <h2 id="liner-title" className="display display--md">{shortTitle(album)}</h2>
            </div>

            <div className="liner__main">
              <TrackList tracks={album.songs} />
              {album.songs.length > 0 && (
                <p className="liner__meta">
                  {album.songs.length} tracks · {runtimeOf(album)}
                </p>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
};

export default AlbumGallery;
