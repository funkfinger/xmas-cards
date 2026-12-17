export interface Song {
  songTitle: string;
  songArtist: string;
  songDuration: string;
  songUrl?: string;
}

export interface AlbumData {
  yearId: number;
  albumTitle: string;
  albumImage: string;
  albumDownloadUrl?: string;
  onSpotify?: string;
  onAmazon?: string;
  onAppleMusic?: string;
  songs: Song[];
}

/** The first card went out in 1998, so the volume number follows from the year. */
export const volumeOf = (album: AlbumData) => album.yearId - 1997;

/** "#21: Xmas Card 2018: Headbangin' Holidays" -> "Headbangin' Holidays" */
export const shortTitle = (album: AlbumData) =>
  album.albumTitle
    .replace(/^#\d+:\s*/, "")
    .replace(/^Xmas Card \d{4}:\s*/, "")
    .replace(/\s+\d{4}$/, "")
    .trim();

/** Image paths in the data are written both with and without a leading slash. */
export const coverOf = (album: AlbumData) =>
  album.albumImage.startsWith("/") ? album.albumImage : `/${album.albumImage}`;

const toSeconds = (d: string) => {
  const [m, s] = d.split(":").map((n) => parseInt(n, 10));
  return (m || 0) * 60 + (s || 0);
};

export const runtimeOf = (album: AlbumData) => {
  const total = album.songs.reduce((sum, s) => sum + toSeconds(s.songDuration), 0);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

export interface StreamLink {
  label: string;
  href: string;
}

export const streamLinksOf = (album: AlbumData): StreamLink[] =>
  [
    { label: "Apple Music", href: album.onAppleMusic },
    { label: "Spotify", href: album.onSpotify },
    { label: "Amazon Music", href: album.onAmazon },
  ].filter((l): l is StreamLink => Boolean(l.href));

/** The combined playlist of every year's card, one per service. */
export const ALL_YEARS_PLAYLISTS: StreamLink[] = [
  { label: "Apple Music", href: "https://music.apple.com/us/playlist/over-20-years-of-christmas/pl.u-Y58MfzaEy" },
  { label: "Spotify", href: "https://open.spotify.com/playlist/7gHCWiuQwjU8dgDA6tIQby" },
];
