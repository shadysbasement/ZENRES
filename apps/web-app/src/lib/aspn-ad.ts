import { inr } from './format';

const CANVAS_SIZE = 1080;
const CARD_MARGIN = 44;
const CARD_RADIUS = 42;
const CONTENT_PAD = 88;

const DEFAULT_FONT = 'Urbanist, "Helvetica Neue", Arial, sans-serif';
const INK = '#0d0c0b';
const INK_SOFT = '#2f2d2a';
const MUTED = '#6f6b66';
const PAPER = '#f3f2f0';
const MATTE = '#f7f6f3';
const WHITE = '#ffffff';
const PEACH = '#ff934f';

export type AdVariant = 'classic' | 'editorial' | 'studio';

export interface ThemeTokens {
	fontFamily: string;
	accent: string;
}

function readThemeTokens(): ThemeTokens {
	if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
		return { fontFamily: DEFAULT_FONT, accent: PEACH };
	}
	const styles = getComputedStyle(document.documentElement);
	const rawFont = styles.getPropertyValue('--font-sans').trim();
	const rawLemon = styles.getPropertyValue('--lemon').trim();
	return {
		fontFamily: rawFont ? `${rawFont}, ${DEFAULT_FONT}` : DEFAULT_FONT,
		accent: rawLemon || PEACH
	};
}

function formatInrExact(price: number): string {
	if (Number.isInteger(price)) {
		return inr(price);
	}
	return `₹${price.toLocaleString('en-IN', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}

function traceRoundedRect(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number
): void {
	const radius = Math.max(0, Math.min(r, w / 2, h / 2));
	ctx.beginPath();
	ctx.moveTo(x + radius, y);
	ctx.arcTo(x + w, y, x + w, y + h, radius);
	ctx.arcTo(x + w, y + h, x, y + h, radius);
	ctx.arcTo(x, y + h, x, y, radius);
	ctx.arcTo(x, y, x + w, y, radius);
	ctx.closePath();
}

function fitTextWithEllipsis(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
	if (ctx.measureText(text).width <= maxWidth) return text;
	const ellipsis = '…';
	let end = text.length;
	while (end > 0 && ctx.measureText(text.slice(0, end) + ellipsis).width > maxWidth) {
		end -= 1;
	}
	return end > 0 ? text.slice(0, end).trimEnd() + ellipsis : ellipsis;
}

function breakLongWord(ctx: CanvasRenderingContext2D, word: string, maxWidth: number): string[] {
	const chunks: string[] = [];
	let current = '';
	for (const char of Array.from(word)) {
		const next = current + char;
		if (current && ctx.measureText(next).width > maxWidth) {
			chunks.push(current);
			current = char;
		} else {
			current = next;
		}
	}
	if (current) chunks.push(current);
	return chunks;
}

function wrapTitle(
	ctx: CanvasRenderingContext2D,
	text: string,
	maxWidth: number,
	maxLines: number
): string[] {
	const words = text.split(/\s+/).filter(Boolean);
	const lines: string[] = [];
	let current = '';
	let overflowed = false;

	for (let i = 0; i < words.length; i += 1) {
		const word = words[i];
		const candidate = current ? `${current} ${word}` : word;
		if (ctx.measureText(candidate).width <= maxWidth) {
			current = candidate;
			continue;
		}

		if (current) {
			lines.push(current);
			current = '';
			if (lines.length === maxLines) {
				overflowed = true;
				break;
			}
		}

		if (ctx.measureText(word).width <= maxWidth) {
			current = word;
			continue;
		}

		const pieces = breakLongWord(ctx, word, maxWidth);
		for (let p = 0; p < pieces.length; p += 1) {
			if (lines.length === maxLines - 1) {
				const remaining = [pieces.slice(p).join(''), ...words.slice(i + 1)].join(' ');
				current = fitTextWithEllipsis(ctx, remaining, maxWidth);
				overflowed = true;
				break;
			}
			lines.push(pieces[p]);
		}
		if (overflowed) break;
	}

	if (current && lines.length < maxLines) {
		lines.push(current);
	} else if (overflowed && lines.length === maxLines) {
		lines[maxLines - 1] = fitTextWithEllipsis(ctx, lines[maxLines - 1], maxWidth);
	}

	return lines;
}

function containRect(
	srcW: number,
	srcH: number,
	boxX: number,
	boxY: number,
	boxW: number,
	boxH: number
): { x: number; y: number; w: number; h: number } {
	const scale = Math.min(boxW / srcW, boxH / srcH);
	const w = srcW * scale;
	const h = srcH * scale;
	return {
		x: boxX + (boxW - w) / 2,
		y: boxY + (boxH - h) / 2,
		w,
		h
	};
}

function drawCanvasBackdrop(ctx: CanvasRenderingContext2D): void {
	ctx.fillStyle = PAPER;
	ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

	const warmGlow = ctx.createRadialGradient(900, 120, 20, 900, 120, 560);
	warmGlow.addColorStop(0, 'rgba(255, 147, 79, 0.24)');
	warmGlow.addColorStop(1, 'rgba(255, 147, 79, 0)');
	ctx.fillStyle = warmGlow;
	ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

	const lightGlow = ctx.createRadialGradient(140, 100, 20, 140, 100, 520);
	lightGlow.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
	lightGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
	ctx.fillStyle = lightGlow;
	ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
}

function drawOuterCard(ctx: CanvasRenderingContext2D, accent: string): void {
	const cardW = CANVAS_SIZE - CARD_MARGIN * 2;
	const cardH = CANVAS_SIZE - CARD_MARGIN * 2;

	ctx.save();
	ctx.shadowColor = 'rgba(13, 12, 11, 0.10)';
	ctx.shadowBlur = 42;
	ctx.shadowOffsetY = 18;
	traceRoundedRect(ctx, CARD_MARGIN, CARD_MARGIN, cardW, cardH, CARD_RADIUS);
	ctx.fillStyle = WHITE;
	ctx.fill();
	ctx.restore();

	ctx.save();
	traceRoundedRect(ctx, CARD_MARGIN, CARD_MARGIN, cardW, cardH, CARD_RADIUS);
	ctx.clip();
	ctx.fillStyle = INK;
	ctx.fillRect(CARD_MARGIN, CARD_MARGIN, cardW * 0.72, 10);
	ctx.fillStyle = PEACH;
	ctx.fillRect(CARD_MARGIN + cardW * 0.72, CARD_MARGIN, cardW * 0.28, 10);
	ctx.fillStyle = accent;
	ctx.fillRect(CARD_MARGIN, CARD_MARGIN, 116, 10);
	ctx.restore();

	traceRoundedRect(ctx, CARD_MARGIN, CARD_MARGIN, cardW, cardH, CARD_RADIUS);
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.08)';
	ctx.lineWidth = 2;
	ctx.stroke();
}

function drawHeader(ctx: CanvasRenderingContext2D, tokens: ThemeTokens): void {
	const headerCenterY = 114;

	ctx.save();
	ctx.beginPath();
	ctx.arc(CONTENT_PAD + 10, headerCenterY, 9, 0, Math.PI * 2);
	ctx.fillStyle = tokens.accent;
	ctx.fill();
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.14)';
	ctx.lineWidth = 1.5;
	ctx.stroke();

	ctx.fillStyle = INK;
	ctx.font = `700 28px ${tokens.fontFamily}`;
	ctx.textBaseline = 'middle';
	ctx.textAlign = 'left';
	ctx.fillText('ZENRES', CONTENT_PAD + 32, headerCenterY + 1);

	const badgeText = 'PRODUCT AD';
	ctx.font = `600 15px ${tokens.fontFamily}`;
	const badgePadX = 20;
	const badgeH = 38;
	const badgeW = ctx.measureText(badgeText).width + badgePadX * 2;
	const badgeX = CANVAS_SIZE - CONTENT_PAD - badgeW;
	const badgeY = headerCenterY - badgeH / 2;

	traceRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
	ctx.fillStyle = 'rgba(13, 12, 11, 0.06)';
	ctx.fill();

	ctx.fillStyle = INK_SOFT;
	ctx.textAlign = 'center';
	ctx.fillText(badgeText, badgeX + badgeW / 2, headerCenterY + 1);
	ctx.restore();
}

function drawPhotoShowcase(
	ctx: CanvasRenderingContext2D,
	photo: HTMLImageElement,
	srcW: number,
	srcH: number
): void {
	const frameX = CONTENT_PAD;
	const frameY = 166;
	const frameW = CANVAS_SIZE - CONTENT_PAD * 2;
	const frameH = 576;
	const frameR = 28;

	traceRoundedRect(ctx, frameX, frameY, frameW, frameH, frameR);
	ctx.fillStyle = MATTE;
	ctx.fill();

	ctx.save();
	traceRoundedRect(ctx, frameX, frameY, frameW, frameH, frameR);
	ctx.clip();

	const stageGlow = ctx.createRadialGradient(
		frameX + frameW / 2,
		frameY + frameH * 0.48,
		24,
		frameX + frameW / 2,
		frameY + frameH * 0.48,
		frameW * 0.56
	);
	stageGlow.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
	stageGlow.addColorStop(1, 'rgba(243, 242, 240, 0)');
	ctx.fillStyle = stageGlow;
	ctx.fillRect(frameX, frameY, frameW, frameH);

	const pad = 34;
	const target = containRect(
		srcW,
		srcH,
		frameX + pad,
		frameY + pad,
		frameW - pad * 2,
		frameH - pad * 2
	);

	ctx.save();
	ctx.shadowColor = 'rgba(13, 12, 11, 0.14)';
	ctx.shadowBlur = 32;
	ctx.shadowOffsetY = 14;
	traceRoundedRect(ctx, target.x, target.y, target.w, target.h, 18);
	ctx.fillStyle = WHITE;
	ctx.fill();
	ctx.restore();

	ctx.save();
	traceRoundedRect(ctx, target.x, target.y, target.w, target.h, 18);
	ctx.clip();
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(photo, target.x, target.y, target.w, target.h);
	ctx.restore();

	ctx.restore();

	traceRoundedRect(ctx, frameX, frameY, frameW, frameH, frameR);
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.08)';
	ctx.lineWidth = 1.5;
	ctx.stroke();
}

function drawPricingAndTitle(
	ctx: CanvasRenderingContext2D,
	title: string,
	price: number,
	tokens: ThemeTokens
): void {
	const dividerY = 774;
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.09)';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(CONTENT_PAD, dividerY);
	ctx.lineTo(CANVAS_SIZE - CONTENT_PAD, dividerY);
	ctx.stroke();

	const totalW = CANVAS_SIZE - CONTENT_PAD * 2;
	const priceLabel = formatInrExact(price);
	const pricePadX = 30;
	const maxPriceCardW = 368;
	const minPriceCardW = 200;

	let priceFontSize = 52;
	ctx.font = `600 ${priceFontSize}px ${tokens.fontFamily}`;
	while (priceFontSize > 28 && ctx.measureText(priceLabel).width + pricePadX * 2 > maxPriceCardW) {
		priceFontSize -= 2;
		ctx.font = `600 ${priceFontSize}px ${tokens.fontFamily}`;
	}

	const measuredPriceW = ctx.measureText(priceLabel).width;
	ctx.font = `600 14px ${tokens.fontFamily}`;
	const labelRowW = 14 + ctx.measureText('LISTED PRICE').width;
	const priceCardW = Math.min(
		maxPriceCardW,
		Math.max(minPriceCardW, Math.max(measuredPriceW, labelRowW) + pricePadX * 2)
	);
	const priceCardH = 124;
	const priceCardX = CANVAS_SIZE - CONTENT_PAD - priceCardW;
	const priceCardY = 808;

	ctx.save();
	ctx.shadowColor = 'rgba(13, 12, 11, 0.16)';
	ctx.shadowBlur = 24;
	ctx.shadowOffsetY = 10;
	traceRoundedRect(ctx, priceCardX, priceCardY, priceCardW, priceCardH, 24);
	ctx.fillStyle = INK;
	ctx.fill();
	ctx.restore();

	ctx.beginPath();
	ctx.arc(priceCardX + pricePadX + 5, priceCardY + 34, 5, 0, Math.PI * 2);
	ctx.fillStyle = tokens.accent;
	ctx.fill();

	ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
	ctx.font = `600 14px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('LISTED PRICE', priceCardX + pricePadX + 18, priceCardY + 35);

	ctx.fillStyle = WHITE;
	ctx.font = `600 ${priceFontSize}px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.fillText(
		fitTextWithEllipsis(ctx, priceLabel, priceCardW - pricePadX * 2),
		priceCardX + pricePadX,
		priceCardY + 95
	);

	const titleMaxW = totalW - priceCardW - 36;
	ctx.fillStyle = MUTED;
	ctx.font = `600 14px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('PRODUCT', CONTENT_PAD, 822);

	ctx.fillStyle = INK;
	ctx.font = `600 40px ${tokens.fontFamily}`;
	ctx.textBaseline = 'alphabetic';
	const lines = wrapTitle(ctx, title, titleMaxW, 2);
	lines.forEach((line, index) => {
		ctx.fillText(line, CONTENT_PAD, 872 + index * 48);
	});
}

function drawFooter(ctx: CanvasRenderingContext2D, tokens: ThemeTokens): void {
	const footerY = 992;
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.06)';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(CONTENT_PAD, 960);
	ctx.lineTo(CANVAS_SIZE - CONTENT_PAD, 960);
	ctx.stroke();

	ctx.fillStyle = MUTED;
	ctx.font = `500 17px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('Created locally with ZENRES', CONTENT_PAD, footerY);

	ctx.fillStyle = INK_SOFT;
	ctx.font = `600 16px ${tokens.fontFamily}`;
	ctx.textAlign = 'right';
	ctx.fillText('INR', CANVAS_SIZE - CONTENT_PAD, footerY);
}

function drawEditorialLayout(
	ctx: CanvasRenderingContext2D,
	photo: HTMLImageElement,
	srcW: number,
	srcH: number,
	cleanTitle: string,
	price: number,
	tokens: ThemeTokens
): void {
	const stone = '#ebe8e2';
	ctx.fillStyle = stone;
	ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

	// Top editorial masthead
	ctx.fillStyle = INK;
	ctx.fillRect(64, 58, 952, 2);

	ctx.beginPath();
	ctx.arc(74, 92, 7, 0, Math.PI * 2);
	ctx.fillStyle = PEACH;
	ctx.fill();

	ctx.fillStyle = INK;
	ctx.font = `700 24px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('ZENRES', 92, 93);

	ctx.fillStyle = MUTED;
	ctx.font = `600 14px ${tokens.fontFamily}`;
	ctx.textAlign = 'right';
	ctx.fillText('PRODUCT EDITION · INR', 1016, 93);

	ctx.fillStyle = 'rgba(13, 12, 11, 0.14)';
	ctx.fillRect(64, 122, 952, 1.5);

	// Left portrait photo panel
	const panelX = 64;
	const panelY = 158;
	const panelW = 510;
	const panelH = 776;
	ctx.save();
	ctx.shadowColor = 'rgba(13, 12, 11, 0.08)';
	ctx.shadowBlur = 30;
	ctx.shadowOffsetY = 14;
	traceRoundedRect(ctx, panelX, panelY, panelW, panelH, 24);
	ctx.fillStyle = WHITE;
	ctx.fill();
	ctx.restore();

	traceRoundedRect(ctx, panelX, panelY, panelW, panelH, 24);
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.08)';
	ctx.lineWidth = 1.5;
	ctx.stroke();

	const box = containRect(srcW, srcH, panelX + 28, panelY + 28, panelW - 56, panelH - 56);
	ctx.save();
	traceRoundedRect(ctx, box.x, box.y, box.w, box.h, 14);
	ctx.clip();
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(photo, box.x, box.y, box.w, box.h);
	ctx.restore();

	// Right editorial text column
	const colX = 620;
	const colW = 396;

	const pillText = 'PRODUCT AD';
	ctx.font = `600 13px ${tokens.fontFamily}`;
	const pillW = ctx.measureText(pillText).width + 30;
	traceRoundedRect(ctx, colX, 178, pillW, 32, 16);
	ctx.fillStyle = 'rgba(13, 12, 11, 0.08)';
	ctx.fill();
	ctx.fillStyle = INK_SOFT;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(pillText, colX + pillW / 2, 195);

	// Title (auto step-down up to 4 lines for long names)
	let titleSize = 46;
	let titleLines: string[] = [];
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	while (titleSize >= 30) {
		ctx.font = `600 ${titleSize}px ${tokens.fontFamily}`;
		titleLines = wrapTitle(ctx, cleanTitle, colW, 4);
		if (titleLines.length <= 3 || titleSize === 30) break;
		titleSize -= 4;
	}
	const titleStartY = 278;
	const lineStep = Math.round(titleSize * 1.18);
	ctx.fillStyle = INK;
	ctx.font = `600 ${titleSize}px ${tokens.fontFamily}`;
	titleLines.forEach((line, i) => {
		ctx.fillText(line, colX, titleStartY + i * lineStep);
	});

	// Short peach rule
	const ruleY = Math.max(460, titleStartY + titleLines.length * lineStep + 18);
	ctx.fillStyle = PEACH;
	ctx.fillRect(colX, ruleY, 72, 6);

	// Price block
	const priceLabel = formatInrExact(price);
	let priceSize = 62;
	ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
	while (priceSize > 28 && ctx.measureText(priceLabel).width > colW) {
		priceSize -= 2;
		ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
	}

	const priceLabelY = ruleY + 52;
	ctx.fillStyle = MUTED;
	ctx.font = `600 14px ${tokens.fontFamily}`;
	ctx.fillText('LISTED PRICE', colX, priceLabelY);

	ctx.fillStyle = INK;
	ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
	ctx.fillText(fitTextWithEllipsis(ctx, priceLabel, colW), colX, priceLabelY + priceSize + 8);

	// Factual metadata block
	const metaY = 824;
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.12)';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(colX, metaY);
	ctx.lineTo(colX + colW, metaY);
	ctx.stroke();

	ctx.fillStyle = MUTED;
	ctx.font = `500 15px ${tokens.fontFamily}`;
	ctx.textBaseline = 'middle';
	ctx.fillText('CURRENCY', colX, metaY + 34);
	ctx.fillStyle = INK;
	ctx.font = `600 15px ${tokens.fontFamily}`;
	ctx.textAlign = 'right';
	ctx.fillText('INR', colX + colW, metaY + 34);

	ctx.fillStyle = MUTED;
	ctx.font = `500 15px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.fillText('FORMAT', colX, metaY + 68);
	ctx.fillStyle = INK;
	ctx.font = `600 15px ${tokens.fontFamily}`;
	ctx.textAlign = 'right';
	ctx.fillText('1:1 SQUARE', colX + colW, metaY + 68);

	// Footer
	ctx.strokeStyle = 'rgba(13, 12, 11, 0.14)';
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.moveTo(64, 974);
	ctx.lineTo(1016, 974);
	ctx.stroke();

	ctx.fillStyle = MUTED;
	ctx.font = `500 16px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('Created locally with ZENRES', 64, 1012);
	ctx.textAlign = 'right';
	ctx.fillText('1080 × 1080', 1016, 1012);
}

function drawStudioLayout(
	ctx: CanvasRenderingContext2D,
	photo: HTMLImageElement,
	srcW: number,
	srcH: number,
	cleanTitle: string,
	price: number,
	tokens: ThemeTokens
): void {
	const slate = '#191b1f';
	const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_SIZE);
	bg.addColorStop(0, slate);
	bg.addColorStop(1, INK);
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

	const spotlight = ctx.createRadialGradient(540, 260, 40, 540, 420, 560);
	spotlight.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
	spotlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
	ctx.fillStyle = spotlight;
	ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

	// Minimal architectural inner frame
	traceRoundedRect(ctx, 36, 36, CANVAS_SIZE - 72, CANVAS_SIZE - 72, 32);
	ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
	ctx.lineWidth = 1.5;
	ctx.stroke();

	// Centered top masthead
	ctx.beginPath();
	ctx.arc(468, 92, 7, 0, Math.PI * 2);
	ctx.fillStyle = PEACH;
	ctx.fill();

	ctx.fillStyle = '#f3f2ee';
	ctx.font = `700 24px ${tokens.fontFamily}`;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText('ZENRES · STUDIO', 486, 93);

	// Centered floating photo pedestal
	const stageX = 128;
	const stageY = 138;
	const stageW = 824;
	const stageH = 588;
	ctx.save();
	ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
	ctx.shadowBlur = 46;
	ctx.shadowOffsetY = 22;
	traceRoundedRect(ctx, stageX, stageY, stageW, stageH, 30);
	ctx.fillStyle = MATTE;
	ctx.fill();
	ctx.restore();

	const box = containRect(srcW, srcH, stageX + 34, stageY + 34, stageW - 68, stageH - 68);
	ctx.save();
	traceRoundedRect(ctx, box.x, box.y, box.w, box.h, 18);
	ctx.clip();
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(photo, box.x, box.y, box.w, box.h);
	ctx.restore();

	// Centered title
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = '#f3f2ee';
	let titleSize = 42;
	ctx.font = `500 ${titleSize}px ${tokens.fontFamily}`;
	const titleLines = wrapTitle(ctx, cleanTitle, 860, 2);
	if (titleLines.length > 1) {
		titleSize = 38;
		ctx.font = `500 ${titleSize}px ${tokens.fontFamily}`;
	}
	const titleY = titleLines.length > 1 ? 792 : 810;
	titleLines.forEach((line, i) => {
		ctx.fillText(line, CANVAS_SIZE / 2, titleY + i * 48);
	});

	// Centered solid white price pill
	const priceLabel = formatInrExact(price);
	let priceSize = 44;
	ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
	while (priceSize > 26 && ctx.measureText(priceLabel).width + 88 > 780) {
		priceSize -= 2;
		ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
	}
	const pillW = Math.min(780, Math.max(250, ctx.measureText(priceLabel).width + 88));
	const pillH = 78;
	const pillX = (CANVAS_SIZE - pillW) / 2;
	const pillY = 886;

	traceRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
	ctx.fillStyle = WHITE;
	ctx.fill();

	ctx.fillStyle = INK;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
	ctx.fillText(fitTextWithEllipsis(ctx, priceLabel, pillW - 48), CANVAS_SIZE / 2, pillY + pillH / 2 + 1);

	// Centered footer
	ctx.fillStyle = PEACH;
	ctx.fillRect(CANVAS_SIZE / 2 - 28, 984, 56, 3);

	ctx.fillStyle = 'rgba(243, 242, 238, 0.62)';
	ctx.font = `500 15px ${tokens.fontFamily}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText('Created locally with ZENRES · INR', CANVAS_SIZE / 2, 1012);
}

/**
 * Renders a polished, local-only 1080×1080 PNG product ad creative in the browser.
 * Includes only the provided product photo, title, and INR listed price — no unsupported claims.
 */
export async function createAd(
	photo: HTMLImageElement,
	title: string,
	price: number,
	poster = false,
	variant: AdVariant = 'classic'
): Promise<Blob> {
	if (typeof document === 'undefined') {
		throw new Error('createAd requires a browser environment with canvas support.');
	}

	const cleanTitle = title.replace(/\s+/g, ' ').trim();
	if (!cleanTitle) {
		throw new Error('Product title is required to create an ad.');
	}
	if (!Number.isFinite(price) || price <= 0) {
		throw new Error('Price must be a positive finite number in INR.');
	}

	const srcW = photo?.naturalWidth ?? 0;
	const srcH = photo?.naturalHeight ?? 0;
	if (!photo || !photo.complete || srcW <= 0 || srcH <= 0) {
		throw new Error('Product photo must finish loading before creating an ad.');
	}

	if (document.fonts?.ready) {
		try {
			await document.fonts.ready;
		} catch {
			// Fall back to configured system fonts if webfont loading fails.
		}
	}

	const canvas = document.createElement('canvas');
	canvas.width = CANVAS_SIZE;
	canvas.height = CANVAS_SIZE;
	const ctx = canvas.getContext('2d');
	if (!ctx) {
		throw new Error('Unable to initialize 2D canvas context.');
	}

	const tokens = readThemeTokens();
	drawCanvasBackdrop(ctx);
	const resolvedVariant: AdVariant =
		variant === 'editorial' || variant === 'studio' ? variant : 'classic';
	if (poster) {
		ctx.fillStyle = INK;
		ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
		ctx.fillStyle = tokens.accent;
		ctx.fillRect(0, 0, CANVAS_SIZE, 14);
		ctx.fillStyle = PEACH;
		ctx.fillRect(CANVAS_SIZE * 0.72, 0, CANVAS_SIZE * 0.28, 14);

		// Header
		ctx.beginPath();
		ctx.arc(74, 78, 9, 0, Math.PI * 2);
		ctx.fillStyle = tokens.accent;
		ctx.fill();

		ctx.fillStyle = WHITE;
		ctx.font = `700 28px ${tokens.fontFamily}`;
		ctx.textAlign = 'left';
		ctx.textBaseline = 'middle';
		ctx.fillText('ZENRES', 96, 79);

		const badgeText = 'PRODUCT AD';
		ctx.font = `600 15px ${tokens.fontFamily}`;
		const badgeW = ctx.measureText(badgeText).width + 40;
		const badgeH = 38;
		const badgeX = CANVAS_SIZE - 64 - badgeW;
		const badgeY = 78 - badgeH / 2;
		traceRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
		ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
		ctx.fill();
		ctx.fillStyle = WHITE;
		ctx.textAlign = 'center';
		ctx.fillText(badgeText, badgeX + badgeW / 2, 79);

		// Clipped matte photo frame
		const frameX = 64;
		const frameY = 128;
		const frameW = 952;
		const frameH = 594;
		traceRoundedRect(ctx, frameX, frameY, frameW, frameH, 28);
		ctx.fillStyle = WHITE;
		ctx.fill();

		const box = containRect(srcW, srcH, frameX + 28, frameY + 28, frameW - 56, frameH - 56);
		ctx.save();
		traceRoundedRect(ctx, box.x, box.y, box.w, box.h, 16);
		ctx.clip();
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(photo, box.x, box.y, box.w, box.h);
		ctx.restore();

		// Title & INR price without horizontal squashing
		ctx.textAlign = 'left';
		ctx.textBaseline = 'alphabetic';
		ctx.fillStyle = WHITE;
		ctx.font = `700 48px ${tokens.fontFamily}`;
		const titleLines = wrapTitle(ctx, cleanTitle, 952, 2);
		titleLines.forEach((line, i) => {
			ctx.fillText(line, 64, 798 + i * 56);
		});

		const priceLabel = formatInrExact(price);
		let priceSize = 72;
		ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
		while (priceSize > 34 && ctx.measureText(priceLabel).width > 952) {
			priceSize -= 2;
			ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
		}
		ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
		ctx.font = `600 15px ${tokens.fontFamily}`;
		ctx.fillText('LISTED PRICE', 64, 910);

		ctx.fillStyle = tokens.accent;
		ctx.font = `700 ${priceSize}px ${tokens.fontFamily}`;
		ctx.fillText(fitTextWithEllipsis(ctx, priceLabel, 952), 64, 976);

		// Footer
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(64, 1008);
		ctx.lineTo(CANVAS_SIZE - 64, 1008);
		ctx.stroke();

		ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
		ctx.font = `500 16px ${tokens.fontFamily}`;
		ctx.textBaseline = 'middle';
		ctx.textAlign = 'left';
		ctx.fillText('Created locally with ZENRES', 64, 1038);
		ctx.textAlign = 'right';
		ctx.fillText('INR', CANVAS_SIZE - 64, 1038);
	} else if (resolvedVariant === 'editorial') {
		drawEditorialLayout(ctx, photo, srcW, srcH, cleanTitle, price, tokens);
	} else if (resolvedVariant === 'studio') {
		drawStudioLayout(ctx, photo, srcW, srcH, cleanTitle, price, tokens);
	} else {
		drawOuterCard(ctx, tokens.accent);
		drawHeader(ctx, tokens);
		drawPhotoShowcase(ctx, photo, srcW, srcH);
		drawPricingAndTitle(ctx, cleanTitle, price, tokens);
		drawFooter(ctx, tokens);
	}

	return new Promise<Blob>((resolve, reject) => {
		try {
			canvas.toBlob((blob) => {
				if (blob) {
					resolve(blob);
				} else {
					reject(new Error('Failed to encode product ad as PNG.'));
				}
			}, 'image/png');
		} catch (error) {
			reject(
				new Error(
					error instanceof Error
						? `Unable to export ad PNG: ${error.message}`
						: 'Unable to export ad PNG (image may be blocked by CORS).'
				)
			);
		}
	});
}
