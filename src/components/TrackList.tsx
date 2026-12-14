import React from "react";
import type { Song } from "../lib/albums";

interface TrackListProps {
  tracks: Song[];
  showDurations?: boolean;
}

const TrackList: React.FC<TrackListProps> = ({ tracks, showDurations = true }) =>
  tracks.length === 0 ? (
    <p className="tracks__empty">The tracklist is still being wrapped…</p>
  ) : (
  <ol className="tracks">
    {tracks.map((track, index) => (
      <li key={`track-${index}`} className="tracks__item">
        <span className="tracks__n">{index + 1}</span>
        <span className="tracks__body">
          <strong className="tracks__title">{track.songTitle}</strong>
          <span className="tracks__artist">{track.songArtist}</span>
        </span>
        {showDurations && <span className="tracks__dur">{track.songDuration}</span>}
      </li>
    ))}
  </ol>
);

export default TrackList;
