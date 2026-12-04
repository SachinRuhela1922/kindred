import { Toaster as Sonner } from 'sonner';

const Toaster = (props) => (
  <Sonner
    position="top-center"
    richColors
    closeButton
    toastOptions={{ classNames: { toast: 'rounded-2xl shadow-card border', title: 'font-semibold' } }}
    {...props}
  />
);

export { Toaster };
