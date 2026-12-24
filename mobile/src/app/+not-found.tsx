import { Redirect } from "expo-router";

/** A link to a page this version of the app doesn't have goes home, instead of to the router's own error page. */
export default function NotFound() {
  return <Redirect href="/" />;
}
