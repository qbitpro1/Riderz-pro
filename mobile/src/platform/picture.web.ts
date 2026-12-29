import type { ImagePickerAsset } from "expo-image-picker";

/** The web preview has the browser's own file. */
export const pictureFile = (a: ImagePickerAsset): Blob => a.file!;
