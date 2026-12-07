import {
  businessGalleryPhotosSchema,
  EventTypeMetaDataSchema,
  galleryPhotoSchema,
  MAX_BUSINESS_GALLERY_PHOTOS,
  MAX_SERVICE_GALLERY_PHOTOS,
  serviceGalleryPhotosSchema,
  userMetadata,
} from "@rondevu/prisma/zod-utils";
import { describe, expect, it } from "vitest";
import { updateUserMetadataAllowedKeys } from "./updateProfile.schema";

const VALID_WEBP = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

describe("galleryPhotoSchema & metadata wiring", () => {
  it("accepts valid WebP data URLs and HTTPS URLs", () => {
    expect(galleryPhotoSchema.safeParse({ id: "p1", url: VALID_WEBP }).success).toBe(true);
    expect(
      galleryPhotoSchema.safeParse({
        id: "p2",
        url: "https://cdn.rondevu.org/salon.webp",
        caption: "Ana salon",
      }).success
    ).toBe(true);
  });

  it("rejects unsafe schemes and SVG payloads", () => {
    expect(galleryPhotoSchema.safeParse({ id: "x1", url: "javascript:alert(1)" }).success).toBe(false);
    expect(
      galleryPhotoSchema.safeParse({ id: "x2", url: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }).success
    ).toBe(false);
    expect(galleryPhotoSchema.safeParse({ id: "x3", url: "http://example.com/a.jpg" }).success).toBe(false);
  });

  it("enforces max 6 photos for business gallery and max 3 for service gallery", () => {
    const sixPhotos = Array.from({ length: MAX_BUSINESS_GALLERY_PHOTOS }, (_, i) => ({
      id: `b-${i}`,
      url: VALID_WEBP,
    }));
    const sevenPhotos = [...sixPhotos, { id: "b-extra", url: VALID_WEBP }];
    expect(businessGalleryPhotosSchema.safeParse(sixPhotos).success).toBe(true);
    expect(businessGalleryPhotosSchema.safeParse(sevenPhotos).success).toBe(false);

    const threePhotos = Array.from({ length: MAX_SERVICE_GALLERY_PHOTOS }, (_, i) => ({
      id: `s-${i}`,
      url: VALID_WEBP,
    }));
    const fourPhotos = [...threePhotos, { id: "s-extra", url: VALID_WEBP }];
    expect(serviceGalleryPhotosSchema.safeParse(threePhotos).success).toBe(true);
    expect(serviceGalleryPhotosSchema.safeParse(fourPhotos).success).toBe(false);
  });

  it("allows galleryPhotos in userMetadata, EventTypeMetaDataSchema, and updateUserMetadataAllowedKeys", () => {
    const photo = { id: "cover-1", url: VALID_WEBP };
    expect(userMetadata.parse({ galleryPhotos: [photo] })?.galleryPhotos).toEqual([photo]);
    expect(EventTypeMetaDataSchema.parse({ galleryPhotos: [photo] })?.galleryPhotos).toEqual([photo]);
    expect(updateUserMetadataAllowedKeys.parse({ galleryPhotos: [photo] }).galleryPhotos).toEqual([photo]);
  });
});
