export const relationshipKey = (id: string) => "relationship-network.v1." + id;

export function collectionSettingKeys(collectionId: string) {
  return [`studio.v1.${collectionId}`, `axis.art.v1.${collectionId}`, `people:${collectionId}`, `profile:${collectionId}`, relationshipKey(collectionId)];
}
