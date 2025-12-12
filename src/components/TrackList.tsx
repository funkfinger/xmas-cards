import React from 'react';

interface Track {
  songTitle: string;
  songArtist: string;
  songDuration: string;
  songUrl?: string;
}

interface TrackListProps {
  tracks: Track[];
}

const TrackList: React.FC<TrackListProps> = ({ tracks }) => {
  return (
    <div className="track-list">
      <ol>
        {tracks.map((track, index) => {
          return (
            <li key={`track-${index}`}>
              <span className="song-title">{track.songTitle}</span> /{' '}
              <span className="song-artist">{track.songArtist}</span>{' '}
              <span className="song-duration">[{track.songDuration}]</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default TrackList;
