import { BrandLoader } from "@/components/brand/brand-loader";

/**
 * The wait inside a project, scoped to the project.
 *
 * Not `overlay`. The group's boundary above this one covers arriving at a
 * project from anywhere else, and a full-screen lockup is right for that. This
 * one is for moving between a project's own tabs — board, team, requests,
 * approvals — where the header and the tab strip stay exactly where they are
 * and only the panel beneath them is fetching. Dimming the whole screen to
 * change tab reads as a heavier change than the one that happened.
 */
export default function Loading() {
  return <BrandLoader showLabel />;
}
