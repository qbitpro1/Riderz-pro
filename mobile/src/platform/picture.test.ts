import { convertFormDataAsync } from "expo/src/winter/fetch/convertFormData";

/** What Expo's fetch makes of our form on a phone, read back the way a server reads it. */
test("a picture and the transaction ID arrive at the server as a file and a text", async () => {
  const picture = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 0, 255]);
  const parts = [["file", { name: "payment.jpg", type: "image/jpeg", bytes: async () => picture }], ["reference", "412356789012"]];
  const { body, boundary } = await convertFormDataAsync({ entries: () => parts } as unknown as FormData);
  const text = String.fromCharCode(...body);
  expect(text).toContain('name="file"; filename="payment.jpg"\r\ncontent-type: image/jpeg\r\n\r\n');
  expect(text).toContain(String.fromCharCode(...picture));
  expect(text).toContain('name="reference"\r\n\r\n412356789012');
  expect(text.endsWith(`--${boundary}--\r\n`)).toBe(true);
});

test("the old form of a file is refused, so nobody goes back to it", async () => {
  await expect(convertFormDataAsync({ entries: () => [["file", { uri: "file:///a.jpg", name: "a.jpg", type: "image/jpeg" }]] } as unknown as FormData)).rejects.toThrow(/Unsupported/);
});
