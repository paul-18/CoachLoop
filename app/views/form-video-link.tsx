import { ArrowUpRight } from "lucide-react";
import type { ComponentProps } from "react";
import { formVideoUrl } from "../domain/form-video";

const VideoIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" /><path d="M10 9l5 3-5 3z" fill="currentColor" /></svg>;

/** Opens YouTube outside the app. Without `small` it says so in words. */
export function FormVideoLink({ name, small = false, ...rest }: { name: string; small?: boolean } & Omit<ComponentProps<"a">, "href" | "children">) {
  return <a {...rest} href={formVideoUrl(name)} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${name.trim()} form on YouTube`}>
    <VideoIcon />{!small && <><span>Watch form on YouTube</span><ArrowUpRight size={16} aria-hidden="true" /></>}
  </a>;
}
