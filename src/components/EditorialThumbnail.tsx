import Image from 'next/image';
import { withBasePath } from '@/lib/base-path';
import type { EditorialPhoto } from '@/data/editorialPhotos';

export default function EditorialThumbnail({ src, alt }: EditorialPhoto) {
  return <Image className="editorial-thumbnail" src={withBasePath(src)} alt={alt} width={448} height={336} />;
}
