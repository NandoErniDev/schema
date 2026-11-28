import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';
import type { Schema } from './types';

export type DiagramImageFormat = 'png' | 'svg';

interface ExportOptions {
  background: string;
  fileName: string;
  scale?: number;
}

function triggerDownload(dataUrl: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

function estimateBounds(nodes: Node[]): { x: number; y: number; width: number; height: number } {
  if (nodes.length === 0) return { x: 0, y: 0, width: 320, height: 240 };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const node of nodes) {
    const width = node.measured?.width ?? node.width ?? 280;
    const height = node.measured?.height ?? node.height ?? 220;
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + width);
    maxY = Math.max(maxY, node.position.y + height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Renders the diagram viewport to PNG or SVG. The whole diagram is captured,
 * not just the visible area, with the current node positions.
 */
export async function exportDiagram(
  nodes: Node[],
  format: DiagramImageFormat,
  options: ExportOptions,
): Promise<void> {
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewport) throw new Error('The diagram canvas is not ready yet.');
  if (nodes.length === 0) throw new Error('Add a table before exporting an image.');

  const measured = nodes.every(
    (node) => (node.measured?.width ?? node.width) && (node.measured?.height ?? node.height),
  );
  const bounds = measured ? getNodesBounds(nodes) : estimateBounds(nodes);

  const width = Math.min(4000, Math.max(720, Math.round(bounds.width * 1.2 + 160)));
  const height = Math.min(4000, Math.max(480, Math.round(bounds.height * 1.2 + 160)));
  const { x, y, zoom } = getViewportForBounds(bounds, width, height, 0.2, 2, 0.1);
  const style = {
    width: `${width}px`,
    height: `${height}px`,
    transform: `translate(${x}px, ${y}px) scale(${zoom})`,
    transformOrigin: '0 0',
  };

  const render = format === 'png' ? toPng : toSvg;
  const dataUrl = await render(viewport, {
    backgroundColor: options.background,
    width,
    height,
    style,
    pixelRatio: options.scale ?? 2,
    cacheBust: true,
  });

  triggerDownload(dataUrl, options.fileName);
}

export function diagramFileName(schema: Schema, extension: DiagramImageFormat): string {
  const slug = (schema.name || 'schema')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'schema'}.${extension}`;
}
