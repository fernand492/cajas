export interface IndividualRating {
  id?: string;
  authorName: string;
  score: number; // 1 to 10 (decimal supported: e.g. 8.5)
  note?: string; // personal note / recommendation
  dish?: string; // favorite dish
  ratedAt?: number; // timestamp of this specific rating/visit
}

export interface RestaurantReview {
  id: string;
  placeId: string;
  placeName: string;
  score: number; // 1 to 10 (average if multiple people rated, or single score)
  note: string; // brief review / note
  visitedAt: number; // timestamp
  author?: string;
  ratings?: IndividualRating[]; // Individual ratings by each person or repeat visits
  ratingCount?: number; // total number of times this restaurant has been rated
}

export interface FoodChoice {
  id: string;
  name: string;
  address?: string;
  cuisine?: string;
  note?: string;
  mapsUrl?: string;
  lat?: number;
  lng?: number;
  review?: RestaurantReview; // Attached review if already visited
}

export interface SurpriseGameData {
  id: string; // unique identifier for locking per game
  title: string;
  creatorName: string;
  options: FoodChoice[];
  createdAt: number;
}

export interface ShuffledBox {
  boxIndex: number; // 0, 1, 2, 3, 4 (visual theme)
  option: FoodChoice;
  opened: boolean;
}

export interface CreatedGameRecord {
  id: string;
  title: string;
  creatorName: string;
  places: string[];
  createdAt: number;
  shareUrl: string;
}

export interface SavedMapPlace {
  id: string;
  name: string;
  address?: string;
  cuisine?: string;
  note?: string;
  mapsUrl?: string;
  lat?: number;
  lng?: number;
  addedAt: number;
  review?: RestaurantReview; // Attached review if already visited
}
