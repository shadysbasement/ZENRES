// Watermelon UI "Copy Confirm" (https://ui.watermelon.sh), adapted: inline layout,
// dark theme, monospace command preview, clipboard fallback.
import { CheckIcon, CopyIcon, TerminalSquare } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { type ReactNode, useState } from 'react';

interface CopyConfirmProps {
  title?: string;
  icon?: ReactNode;
  valueToCopy: string;
  copiedText?: string;
  copyText?: string;
  className?: string;
}

export default function CopyConfirm({
  title,
  icon = <TerminalSquare size={16} />,
  valueToCopy,
  copiedText = 'Copied',
  copyText = 'Copy',
  className = '',
}: CopyConfirmProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(valueToCopy);
    } catch {
      const t = document.createElement('textarea');
      t.value = valueToCopy; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-2.5 pl-4 pr-3 backdrop-blur">
        <span className="shrink-0 text-zinc-500">{icon}</span>
        <code className="truncate font-mono text-[13px] text-zinc-300" title={valueToCopy}>
          {title ?? valueToCopy}
        </code>
      </div>
      <motion.button
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        animate={{ backgroundColor: copied ? '#15803d' : '#27272a' }}
        onClick={handleCopy}
        aria-label={copied ? 'Copied' : `Copy: ${valueToCopy}`}
        className="relative flex shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full px-4 py-2.5 text-white"
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={copied ? 'check' : 'copy'}
            initial={{ opacity: 0, scale: 0.25, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.25, filter: 'blur(4px)' }}
            transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
          >
            {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
          </motion.div>
        </AnimatePresence>
        <AnimatedText from={copyText} to={copiedText} isCopied={copied} />
      </motion.button>
    </div>
  );
}

const AnimatedText = ({ from, to, isCopied }: { from: string; to: string; isCopied: boolean }) => {
  const activeText = isCopied ? to : from;
  return (
    <div className="flex text-sm font-medium tracking-tight will-change-transform">
      <AnimatePresence mode="popLayout" initial={false}>
        {activeText.split('').map((char, index) => (
          <motion.span
            key={char + index}
            layout
            initial={{ opacity: 0, y: 5, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 200, damping: 20, delay: 0.03 * index } }}
            exit={{ opacity: 0, y: -5, scale: 0.7 }}
          >
            {char === ' ' ? ' ' : char}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
};
