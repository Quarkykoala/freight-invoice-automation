import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestShipment } from './testFixtures';

const callGlmOcrMock = vi.fn();
const callGlm51Mock = vi.fn();

vi.mock('../src/services/ai/providers/glmOcrProvider', () => ({
  callGlmOcr: callGlmOcrMock
}));

vi.mock('../src/services/ai/providers/glm51Provider', async () => {
  const actual = await vi.importActual<typeof import('../src/services/ai/providers/glm51Provider')>(
    '../src/services/ai/providers/glm51Provider'
  );
  return {
    ...actual,
    callGlm51: callGlm51Mock
  };
});

describe('extraction orchestrator binary OCR handoff', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GLM_API_KEY = 'test-key';
  });

  it('uses input.filePath for OCR and sends OCR text into GLM extraction', async () => {
    const shipment = createTestShipment();
    callGlmOcrMock.mockResolvedValue({
      fullText: 'OCR TEXT FROM PDF',
      blocks: [{ text: 'OCR TEXT FROM PDF', confidence: 0.92 }]
    });
    callGlm51Mock.mockResolvedValue({
      rawOutput: JSON.stringify(shipment),
      usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 }
    });

    const { orchestrateExtraction } = await import('../src/services/ai/extractionOrchestrator');

    const result = await orchestrateExtraction(
      {
        documentId: 'doc-binary-1',
        rawText: '',
        filePath: 'C:/tmp/invoice.pdf',
        options: {}
      },
      {
        useMock: false,
        skipOcr: false
      }
    );

    expect(callGlmOcrMock).toHaveBeenCalledWith('C:/tmp/invoice.pdf', true);
    expect(callGlm51Mock).toHaveBeenCalledTimes(1);
    expect(callGlm51Mock.mock.calls[0][0]).toContain('OCR TEXT FROM PDF');
    expect(result.rawText).toBe('OCR TEXT FROM PDF');
    expect(result.validation.valid).toBe(true);
  });
});
