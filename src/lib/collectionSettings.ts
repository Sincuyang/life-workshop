export function collectionSettingKeys(collectionId: string) {
  return [`studio.v1.${collectionId}`, `axis.art.v1.${collectionId}`, `people:${collectionId}`, `profile:${collectionId}`];
}
