import React, { useState } from 'react';
import Album from './Album';
import TrackList from './TrackList';

interface AlbumData {
  yearId: number;
  albumTitle: string;
  albumImage: string;
  albumDownloadUrl?: string;
  onSpotify?: string;
  onAmazon?: string;
  songs: {
    songTitle: string;
    songArtist: string;
    songDuration: string;
    songUrl?: string;
  }[];
}

interface AlbumGalleryProps {
  albums: AlbumData[];
}

const AlbumGallery: React.FC<AlbumGalleryProps> = ({ albums }) => {
  const [showModal, setShowModal] = useState(false);
  const currentAlbum = albums[0];
  const priorAlbums = albums.slice(1);
  const [currentModalAlbum, setCurrentModalAlbum] = useState(currentAlbum);

  const modalAlbum = (album: AlbumData) => {
    setCurrentModalAlbum(album);
    setShowModal(true);
  };

  return (
    <>
      <main>
        <div className="albums">
          <div className="current-album">
            <Album
              key={currentAlbum.yearId}
              album={currentAlbum}
              size={450}
              clickAction={modalAlbum}
            />
          </div>
          <div className="past-albums">
            {priorAlbums.map((album) => {
              return (
                <div className="past-album" key={album.yearId}>
                  <Album
                    key={album.yearId}
                    album={album}
                    clickAction={modalAlbum}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </main>

      <div className={showModal ? 'show-modal' : 'hide-modal'}>
        <div className="album-modal">
          <button
            onClick={() => {
              setShowModal(false);
            }}
          >
            close
          </button>
          <Album
            album={currentModalAlbum}
            size={350}
          />
          <TrackList tracks={currentModalAlbum.songs} />
        </div>
      </div>
    </>
  );
};

export default AlbumGallery;
