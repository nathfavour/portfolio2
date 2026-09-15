import React, { useState, useCallback } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { FileDown, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

/**
 * High-fidelity PDF exporter that captures the portfolio with its complete
 * visual design, obsidian dark mode (#000000 / #161412), contrasts, typography,
 * borders, and Lucide icons formatted into standard A4 portrait pages.
 */
export async function exportPortfolioToPdf(
    onProgress?: (status: string) => void
): Promise<void> {
    const root = document.getElementById('portfolio-export-root');
    if (!root) {
        throw new Error('Portfolio container "#portfolio-export-root" was not found.');
    }

    onProgress?.('Preparing portrait layout...');

    // Scroll to top to ensure complete viewport coordinate alignment
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    await new Promise((resolve) => setTimeout(resolve, 150));

    onProgress?.('Capturing visual styles & contrasts...');

    const rootRect = root.getBoundingClientRect();

    // Identify bento cards and major blocks to avoid slicing cards in half across pages
    const cardElements = Array.from(
        root.querySelectorAll<HTMLElement>('header, footer, [class*="rounded-[22px]"], .bento-card, [data-pdf-block]')
    );

    const blockBoundaries = cardElements.map((el) => {
        const rect = el.getBoundingClientRect();
        return {
            top: rect.top - rootRect.top,
            bottom: rect.bottom - rootRect.top,
        };
    });

    const canvas = await html2canvas(root, {
        scale: 2, // 2x Retina resolution for razor-sharp typography and icons
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#000000',
        logging: false,
        ignoreElements: (element) => element.getAttribute('data-pdf-ignore') === 'true',
        onclone: (clonedDoc) => {
            const clonedRoot = clonedDoc.getElementById('portfolio-export-root');
            if (clonedRoot) {
                clonedRoot.style.backgroundColor = '#000000';
                clonedRoot.style.color = '#F5F2ED';
            }
            clonedDoc.body.style.backgroundColor = '#000000';
        },
    });

    onProgress?.('Compiling portrait PDF...');

    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210mm
    const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297mm

    // Height of one portrait A4 page in canvas pixels
    const pageHeightPx = Math.floor((canvas.width * pageHeightMm) / pageWidthMm);

    // Scale mapping DOM coordinates to canvas pixels
    const scale = canvas.width / (rootRect.width || 1);
    const blocksInCanvasPx = blockBoundaries.map((b) => ({
        top: b.top * scale,
        bottom: b.bottom * scale,
    }));

    let currentY = 0;
    let pageIndex = 0;

    while (currentY < canvas.height - 10) {
        onProgress?.(`Rendering portrait page ${pageIndex + 1}...`);

        let nextCutY = currentY + pageHeightPx;

        if (nextCutY >= canvas.height) {
            nextCutY = canvas.height;
        } else {
            // Check if nextCutY slices through the middle of any card
            const intersectedBlock = blocksInCanvasPx.find(
                (b) => b.top < nextCutY && b.bottom > nextCutY
            );

            // If it slices through a block and cutting before it doesn't leave the page mostly blank (>45% filled)
            if (intersectedBlock && (intersectedBlock.top - currentY) > pageHeightPx * 0.45) {
                nextCutY = Math.floor(intersectedBlock.top - 10 * scale);
            }
        }

        const sliceHeight = nextCutY - currentY;
        if (sliceHeight <= 0) break;

        // Create page canvas with exact portrait A4 proportions
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = pageHeightPx;
        const pageCtx = pageCanvas.getContext('2d');

        if (pageCtx) {
            // Pitch black background preserving the deep obsidian palette
            pageCtx.fillStyle = '#000000';
            pageCtx.fillRect(0, 0, canvas.width, pageHeightPx);

            pageCtx.drawImage(
                canvas,
                0,
                currentY,
                canvas.width,
                sliceHeight,
                0,
                0,
                canvas.width,
                sliceHeight
            );

            const pageImgData = pageCanvas.toDataURL('image/jpeg', 0.95);

            if (pageIndex > 0) {
                pdf.addPage('a4', 'portrait');
            }

            pdf.addImage(
                pageImgData,
                'JPEG',
                0,
                0,
                pageWidthMm,
                pageHeightMm,
                undefined,
                'FAST'
            );
        }

        currentY = nextCutY;
        pageIndex++;
    }

    onProgress?.('Saving file...');
    pdf.save('Nath_Favour_Portfolio.pdf');
}

/**
 * Hook to manage PDF export state and trigger
 */
export function usePdfExport() {
    const [isExporting, setIsExporting] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [isSuccess, setIsSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const exportPdf = useCallback(async () => {
        if (isExporting) return;
        setIsExporting(true);
        setStatusMessage('Preparing portrait layout...');
        setError(null);
        setIsSuccess(false);

        try {
            await exportPortfolioToPdf((msg) => setStatusMessage(msg));
            setIsSuccess(true);
            setStatusMessage('PDF Downloaded!');
            setTimeout(() => {
                setStatusMessage(null);
                setIsExporting(false);
                setIsSuccess(false);
            }, 3000);
        } catch (err: unknown) {
            console.error('PDF export error:', err);
            setError(err instanceof Error ? err.message : 'Export failed. Please try again.');
            setIsExporting(false);
            setTimeout(() => setError(null), 4000);
        }
    }, [isExporting]);

    return { isExporting, statusMessage, isSuccess, error, exportPdf };
}

/**
 * Floating tactile action button fixed in the bottom right corner
 */
export const FloatingPdfButton: React.FC<{
    onClick: () => void;
    isExporting: boolean;
    statusMessage: string | null;
    isSuccess: boolean;
    error: string | null;
}> = ({ onClick, isExporting, statusMessage, isSuccess, error }) => {
    return (
        <div 
            data-pdf-ignore="true" 
            className="fixed bottom-5 right-5 sm:bottom-8 sm:right-8 z-50 flex flex-col items-end gap-2"
        >
            {error && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-red-950/90 border border-red-500/40 text-red-200 text-xs font-mono shadow-2xl backdrop-blur-md animate-fade-in">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            <button
                type="button"
                onClick={onClick}
                disabled={isExporting}
                title="Export portfolio as Portrait PDF (A4)"
                className={`
                    group relative inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl
                    bg-[#161412]/95 hover:bg-black text-white font-mono text-xs sm:text-sm font-semibold
                    border ${isSuccess ? 'border-emerald-500/60 text-emerald-300' : 'border-pink-500/40 hover:border-pink-500'}
                    shadow-[0_8px_30px_rgb(0,0,0,0.8)] hover:shadow-pink-500/20
                    backdrop-blur-md transition-all duration-200 cursor-pointer
                    active:scale-[0.97] disabled:opacity-80 disabled:cursor-not-allowed
                `}
            >
                {/* Background glow */}
                <span className="absolute inset-0 rounded-2xl bg-gradient-to-r from-pink-500/10 to-indigo-500/10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></span>

                {isExporting ? (
                    <>
                        <Loader2 className="w-4 h-4 text-pink-400 animate-spin shrink-0" />
                        <span className="text-white/90">{statusMessage || 'Exporting...'}</span>
                    </>
                ) : isSuccess ? (
                    <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="text-emerald-300">PDF Saved</span>
                    </>
                ) : (
                    <>
                        <div className="p-1.5 rounded-lg bg-pink-500/15 border border-pink-500/30 text-pink-400 group-hover:scale-110 transition-transform">
                            <FileDown className="w-4 h-4 text-pink-400" />
                        </div>
                        <div className="flex flex-col text-left">
                            <span className="tracking-tight text-white group-hover:text-pink-300 transition-colors font-bold">
                                Export PDF
                            </span>
                            <span className="text-[10px] text-white/50 uppercase tracking-widest font-mono hidden sm:inline">
                                Portrait A4
                            </span>
                        </div>
                    </>
                )}
            </button>
        </div>
    );
};
