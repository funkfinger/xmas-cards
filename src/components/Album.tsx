import React from "react";

interface AlbumData {
  yearId: number;
  albumTitle: string;
  albumImage: string;
  onSpotify?: string;
  onAmazon?: string;
  onAppleMusic?: string;
  songs: any[];
}

interface AlbumProps {
  album: AlbumData;
  size?: number;
  clickAction?: (album: AlbumData) => void;
}

const Album: React.FC<AlbumProps> = ({ album, size, clickAction }) => {
  const coverSize = size || 250;

  const spotifyLink = album.onSpotify ? (
    <a href={album.onSpotify} target="_blank" rel="noreferrer">
      <img
        src="/images/spotify.png"
        alt="stream on Spotify"
        title="stream on Spotify"
        className="link-logo"
      />
    </a>
  ) : null;

  const amazonLink = album.onAmazon ? (
    <a href={album.onAmazon} target="_blank" rel="noreferrer">
      <img
        src="/images/amazon-music.png"
        alt="stream on Amazon"
        title="stream on Amazon"
        className="link-logo"
      />
    </a>
  ) : null;

  const appleMusicLink = album.onAppleMusic ? (
    <a href={album.onAppleMusic} target="_blank" rel="noreferrer">
      <img
        src="/images/apple-music.png"
        alt="stream on Apple Music"
        title="stream on Apple Music"
        className="link-logo"
      />
    </a>
  ) : null;

  // Use the albumImage path from the data
  const imagePath = album.albumImage;

  const image = (
    <img
      alt={album.albumTitle}
      title={album.albumTitle}
      src={imagePath}
      width={coverSize}
      height={coverSize}
      className="album-cover-art"
    />
  );

  const imageLink = clickAction ? (
    <button
      onClick={() => clickAction(album)}
      className={`no-style w-${coverSize}`}
    >
      {image}
    </button>
  ) : (
    image
  );

  return (
    <div key={`album-${album.yearId}`} className="album">
      {imageLink}
      <h2 className="album-title">
        {album.albumTitle}
        <div className="links">
          {spotifyLink} {amazonLink} {appleMusicLink}
        </div>
      </h2>
    </div>
  );
};

export default Album;
