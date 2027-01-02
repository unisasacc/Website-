import Container from '@/components/ui/Container';
import Button from '@/components/ui/Button';

// Same look as app/error.jsx: brand gradient, orange accent, clear way back.
export default function NotFound() {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="bg-gradient-to-r from-red-600 to-orange-500 bg-clip-text text-7xl font-extrabold text-transparent">404</p>
      <h1 className="mt-4 text-3xl font-extrabold text-ink">Page not found</h1>
      <p className="mt-3 max-w-md text-muted">The page you are looking for does not exist or may have moved.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button href="/" variant="brand" size="lg">Back to home</Button>
        <Button href="/news" variant="secondary" size="lg">Latest news &amp; events</Button>
      </div>
    </Container>
  );
}
