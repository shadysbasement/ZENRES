// Minimal shadcn/ui button (variants used by Kokonut UI's ParticleButton).
import { cva } from 'class-variance-authority'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-phosphor/60 disabled:pointer-events-none disabled:opacity-60',
  {
    variants: {
      variant: {
        default: 'bg-white text-zinc-950 hover:bg-zinc-200',
        secondary: 'bg-white/10 text-white hover:bg-white/15',
        outline: 'border border-white/15 bg-transparent text-white hover:bg-white/5',
        ghost: 'text-zinc-300 hover:bg-white/5 hover:text-white',
        destructive: 'bg-red-500 text-white hover:bg-red-500/90',
        link: 'text-phosphor underline-offset-4 hover:underline',
      },
      size: { default: 'h-10 px-5', sm: 'h-8 px-3 text-xs', lg: 'h-12 px-7 text-[15px]', icon: 'size-10' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
