import { File } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";

/**
 * The chosen picture as a part of a form. Expo's fetch reads the file through this object; React Native's old
 * { uri, name, type } makes it fail with "Unsupported FormDataPart".
 */
export const pictureFile = (a: ImagePickerAsset): Blob => new File(a.uri) as unknown as Blob;
