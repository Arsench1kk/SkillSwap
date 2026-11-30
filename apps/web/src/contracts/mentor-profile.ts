export const mentorCities = ["almaty", "astana"] as const;
export const mentorPublications = [
  "hidden",
  "published",
  "restricted",
] as const;

export type MentorProfileCity = (typeof mentorCities)[number];
export type MentorProfilePublication = (typeof mentorPublications)[number];

export type OwnedMentorProfile = {
  publicId: string;
  displayName: string | null;
  city: MentorProfileCity | null;
  experience: string | null;
  skills: string[];
  publication: MentorProfilePublication;
  canPublish: boolean;
};
