import { Avatar, Style } from "@dicebear/core";
import initials from "@dicebear/styles/initials.json" with { type: "json" };

const avatarStyle = new Style(initials);

export function generateAvatarUrl(username: string): string {
  return new Avatar(avatarStyle, { seed: username.trim(), size: 128 }).toDataUri();
}
