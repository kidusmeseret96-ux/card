import React, { useEffect, useRef } from 'react';
import {
  CANONICAL_CARD_HEIGHT,
  CANONICAL_CARD_WIDTH,
  CardSide,
  IdRecord,
  IdTemplate,
} from '../types/idStudio';
import { renderCardSideToCanvas } from '../utils/canvasRenderer';

interface CardCanvasPreviewProps {
  template: IdTemplate;
  side: CardSide;
  record: IdRecord | null;
  usePlaceholders?: boolean;
  mirrored?: boolean;
  className?: string;
  scale?: number;
}

export const CardCanvasPreview: React.FC<CardCanvasPreviewProps> = ({
  template,
  side,
  record,
  usePlaceholders = false,
  mirrored = false,
  className = '',
  scale = 1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const w = Math.round(CANONICAL_CARD_WIDTH * scale);
    const h = Math.round(CANONICAL_CARD_HEIGHT * scale);
    const dpr = Math.max(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = async () => {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      if (!active) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, w, h);
      if (mirrored) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      await renderCardSideToCanvas(ctx, template, side, record, {
        targetWidth: w,
        targetHeight: h,
        cornerRadius: Math.round(template.cardCornerRadius * scale),
        usePlaceholders,
      });
      ctx.restore();
    };

    void draw();
    return () => {
      active = false;
    };
  }, [template, side, record, usePlaceholders, mirrored, scale]);

  return (
    <canvas
      ref={canvasRef}
      className={`block w-full h-auto ${className}`}
      style={{ aspectRatio: `${CANONICAL_CARD_WIDTH} / ${CANONICAL_CARD_HEIGHT}` }}
    />
  );
};
