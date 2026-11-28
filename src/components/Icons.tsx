import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 3v10M3 8h10" />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.2 10.2 13.5 13.5" />
    </Icon>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 6.5h6.2a3.3 3.3 0 0 1 0 6.6H6.5" />
      <path d="M6 3.6 3.2 6.5 6 9.4" />
    </Icon>
  );
}

export function RedoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12.5 6.5H6.3a3.3 3.3 0 0 0 0 6.6h3.2" />
      <path d="M10 3.6 12.8 6.5 10 9.4" />
    </Icon>
  );
}

export function DatabaseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <ellipse cx="8" cy="3.9" rx="5" ry="1.9" />
      <path d="M3 3.9v8.2c0 1 2.24 1.9 5 1.9s5-.9 5-1.9V3.9" />
      <path d="M3 8c0 1.05 2.24 1.9 5 1.9s5-.85 5-1.9" />
    </Icon>
  );
}

export function KeyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="5.4" cy="10.6" r="2.4" />
      <path d="M7.2 8.8 12.6 3.4M10.6 3.4h2.2v2.2" />
    </Icon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.6 9.4a2.6 2.6 0 0 0 3.7 0l1.8-1.8a2.6 2.6 0 0 0-3.7-3.7L7.3 5" />
      <path d="M9.4 6.6a2.6 2.6 0 0 0-3.7 0L3.9 8.4a2.6 2.6 0 0 0 3.7 3.7L8.7 11" />
    </Icon>
  );
}

export function DiamondIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 3.2 12.8 8 8 12.8 3.2 8 8 3.2Z" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.2 4.4h9.6M6.4 4.4V3.2h3.2v1.2M4.4 4.4l.6 8.2h6l.6-8.2" />
      <path d="M6.9 6.6v4M9.1 6.6v4" />
    </Icon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5.6" y="5.6" width="7.2" height="7.2" rx="1.4" />
      <path d="M10.4 3.2H4.8c-.9 0-1.6.7-1.6 1.6v5.6" />
    </Icon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.8v7.4M5 7.4 8 10.4l3-3" />
      <path d="M2.8 11.2v1.2c0 .5.4.8.9.8h8.6c.5 0 .9-.3.9-.8v-1.2" />
    </Icon>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 10.2V2.8M5 5.8 8 2.8l3 3" />
      <path d="M2.8 11.2v1.2c0 .5.4.8.9.8h8.6c.5 0 .9-.3.9-.8v-1.2" />
    </Icon>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="8" r="2.9" />
      <path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M12.5 3.5l-1 1M4.5 11.5l-1 1" />
    </Icon>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8Z" />
    </Icon>
  );
}

export function XIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4 4 8 8M12 4l-8 8" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4 6.4 4 3.6 4-3.6" />
    </Icon>
  );
}

export function TableIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.4" y="3" width="11.2" height="10" rx="1.4" />
      <path d="M2.4 6.6h11.2M6.4 6.6V13" />
    </Icon>
  );
}

export function SaveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.2 3.2h7.2l2.4 2.4v7.2H3.2V3.2Z" />
      <path d="M5.6 3.2v3.2h4.2V3.2M5.6 12.8V9.2h4.8v3.6" />
    </Icon>
  );
}

export function WarningIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.6 14 13H2L8 2.6Z" />
      <path d="M8 6.4v3.1M8 11.4v.1" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m3.2 8.4 3.1 3.1 6.5-7" />
    </Icon>
  );
}

export function SparkleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.2 9.3 6 13 7.3 9.3 8.6 8 12.4 6.7 8.6 3 7.3 6.7 6 8 2.2Z" />
    </Icon>
  );
}

export function CodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.8 4.6 2.4 8l3.4 3.4M10.2 4.6 13.6 8l-3.4 3.4" />
    </Icon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.8 4.6h10.4M2.8 8h10.4M2.8 11.4h10.4" />
    </Icon>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 5h6.4M12.2 5H13M3 11h3.2M9 11h4" />
      <circle cx="10.8" cy="5" r="1.4" />
      <circle cx="7.6" cy="11" r="1.4" />
    </Icon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 8h9.4M9.6 4.8 12.8 8l-3.2 3.2" />
    </Icon>
  );
}

export function FolderIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.4 4.2c0-.6.5-1 1-1h3l1.2 1.5h4.9c.6 0 1 .4 1 1v6.1c0 .6-.4 1-1 1H3.4c-.5 0-1-.4-1-1V4.2Z" />
    </Icon>
  );
}
