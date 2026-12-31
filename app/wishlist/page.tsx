import { mapDatabaseItemToUnified } from '@/core/mappers/media-mapper';

import { mediaRepository } from '@/lib/db/media-repository';

import { WishlistView } from '@/components/domain/wishlist/wishlist-view';

export default async function WishlistPage() {
  const items = await mediaRepository.getWishlist();

  return <WishlistView items={items.map(mapDatabaseItemToUnified)} />;
}
