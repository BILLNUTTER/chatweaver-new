import ImageKit, { toFile } from '@imagekit/nodejs';
import { config } from '../config.js';

export const imagekitEnabled = Boolean(config.imagekit.privateKey && config.imagekit.urlEndpoint);

let client;
const getClient = () => (client ??= new ImageKit({ privateKey: config.imagekit.privateKey, maxRetries: 2, timeout: 60000 }));

/** Upload a private image. Returns identifiers needed to serve and delete it later. */
export async function uploadImage(buffer, fileName) {
  const res = await getClient().files.upload({
    file: await toFile(buffer, fileName),
    fileName,
    folder: '/chatweaver/images',
    useUniqueFileName: true,
    isPrivateFile: true,
  });
  if (!res.fileId || !res.filePath) throw new Error('ImageKit returned incomplete upload data.');
  return { fileId: res.fileId, filePath: res.filePath };
}

export const deleteImage = (fileId) => getClient().files.delete(fileId);

/** Short-lived signed URL for a private image. */
export function signedImageUrl(filePath, expiresIn = 60) {
  return getClient().helper.buildSrc({
    urlEndpoint: config.imagekit.urlEndpoint.replace(/\/+$/, ''),
    src: filePath,
    signed: true,
    expiresIn,
  });
}
