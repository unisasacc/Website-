import { redirect } from 'next/navigation';

// There is no separate public projects page: the Project Showcase lives on the home page
// (Dashboard → Project Showcase edits it), so /projects goes straight to that section.
export default function ProjectsPage() {
  redirect('/#projects');
}
