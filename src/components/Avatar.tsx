import { avatarBackground, initials } from "@/lib/format";

export function Avatar({ name, email }: { name: string; email: string }) {
  return (
    <span className="av" style={{ background: avatarBackground(email) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
