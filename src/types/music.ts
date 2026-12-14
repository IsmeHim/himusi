export interface Track {
  videoId: string;
  title: string;
  author: string;
  thumbnail: string;
  duration: number; // in seconds
  uploadedDate?: string;
  uploaded?: number; // epoch ms
  views?: number;
  uploaderUrl?: string;
  uploaderAvatar?: string;
}

export interface FavoriteTrackDoc extends Track {
  _id?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlayHistoryDoc extends Track {
  _id?: string;
  playCount: number;
  lastPlayedAt: string;
}

export interface PlaylistDoc {
  _id: string;
  name: string;
  description?: string;
  coverColor?: string;
  tracks: Track[];
  createdAt?: string;
  updatedAt?: string;
}

export type RepeatMode = "off" | "all" | "one";
