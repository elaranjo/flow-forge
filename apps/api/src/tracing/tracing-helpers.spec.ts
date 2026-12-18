import { trace, context, Span, SpanStatusCode, propagation } from '@opentelemetry/api';
import {
  withSpan,
  withSpanSync,
  getCurrentSpan,
  addSpanAttributes,
  addSpanAttribute,
  addSpanEvent,
  recordSpanException,
  setSpanStatus,
  SpanAttributes,
  SpanNames,
  injectTraceContext,
  extractTraceContext,
  getTraceId,
  getSpanId,
  isSpanSampled,
} from './tracing-helpers';

describe('Tracing Helpers', () => {
  let mockSpan: jest.Mocked<Span>;
  let mockTracer: any;

  beforeEach(() => {
    // Create mock span
    mockSpan = {
      setAttribute: jest.fn(),
      setStatus: jest.fn(),
      recordException: jest.fn(),
      addEvent: jest.fn(),
      end: jest.fn(),
      spanContext: jest.fn(() => ({ traceId: '123', spanId: '456' })),
    } as any;

    // Create mock tracer
    mockTracer = {
      startSpan: jest.fn(() => mockSpan),
    };

    // Mock trace.getTracer
    jest.spyOn(trace, 'getTracer').mockReturnValue(mockTracer);

    // Mock trace.setSpan and context.with
    jest.spyOn(trace, 'setSpan').mockImplementation((ctx, span) => ctx);
    jest.spyOn(context, 'with').mockImplementation((ctx, fn) => fn());
    jest.spyOn(trace, 'getSpan').mockReturnValue(mockSpan);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('withSpan', () => {
    it('should create span and execute function', async () => {
      const result = await withSpan('test.operation', async (span) => {
        expect(span).toBe(mockSpan);
        return 'success';
      });

      expect(result).toBe('success');
      expect(mockTracer.startSpan).toHaveBeenCalledWith('test.operation', { kind: undefined });
      expect(mockSpan.setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.OK });
      expect(mockSpan.end).toHaveBeenCalled();
    });

    it('should set initial attributes', async () => {
      await withSpan(
        'test.operation',
        async () => 'success',
        {
          attributes: {
            'user.id': 'user123',
            'request.method': 'POST',
            'request.size': 1024,
          },
        },
      );

      expect(mockSpan.setAttribute).toHaveBeenCalledWith('user.id', 'user123');
      expect(mockSpan.setAttribute).toHaveBeenCalledWith('request.method', 'POST');
      expect(mockSpan.setAttribute).toHaveBeenCalledWith('request.size', 1024);
    });

    it('should handle errors and record exception', async () => {
      const error = new Error('Test error');

      await expect(
        withSpan('test.operation', async () => {
          throw error;
        }),
      ).rejects.toThrow('Test error');

      expect(mockSpan.recordException).toHaveBeenCalledWith(error);
      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: SpanStatusCode.ERROR,
        message: 'Test error',
      });
      expect(mockSpan.end).toHaveBeenCalled();
    });

    it('should handle non-Error exceptions', async () => {
      await expect(
        withSpan('test.operation', async () => {
          throw 'string error';
        }),
      ).rejects.toBe('string error');

      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: SpanStatusCode.ERROR,
        message: 'string error',
      });
      expect(mockSpan.end).toHaveBeenCalled();
    });

    it('should allow span manipulation within function', async () => {
      await withSpan('test.operation', async (span) => {
        span.setAttribute('custom.attr', 'value');
        span.addEvent('custom.event');
      });

      expect(mockSpan.setAttribute).toHaveBeenCalledWith('custom.attr', 'value');
      expect(mockSpan.addEvent).toHaveBeenCalledWith('custom.event');
    });
  });

  describe('withSpanSync', () => {
    it('should create span and execute synchronous function', () => {
      const result = withSpanSync('test.sync', (span) => {
        expect(span).toBe(mockSpan);
        return 42;
      });

      expect(result).toBe(42);
      expect(mockTracer.startSpan).toHaveBeenCalledWith('test.sync', { kind: undefined });
      expect(mockSpan.setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.OK });
      expect(mockSpan.end).toHaveBeenCalled();
    });

    it('should handle synchronous errors', () => {
      const error = new Error('Sync error');

      expect(() =>
        withSpanSync('test.sync', () => {
          throw error;
        }),
      ).toThrow('Sync error');

      expect(mockSpan.recordException).toHaveBeenCalledWith(error);
      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: SpanStatusCode.ERROR,
        message: 'Sync error',
      });
      expect(mockSpan.end).toHaveBeenCalled();
    });
  });

  describe('getCurrentSpan', () => {
    it('should return the current active span', () => {
      const span = getCurrentSpan();
      expect(span).toBe(mockSpan);
    });

    it('should return undefined when no span is active', () => {
      jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);
      const span = getCurrentSpan();
      expect(span).toBeUndefined();
    });
  });

  describe('addSpanAttributes', () => {
    it('should add multiple attributes to current span', () => {
      addSpanAttributes({
        'attr1': 'value1',
        'attr2': 123,
        'attr3': true,
      });

      expect(mockSpan.setAttribute).toHaveBeenCalledWith('attr1', 'value1');
      expect(mockSpan.setAttribute).toHaveBeenCalledWith('attr2', 123);
      expect(mockSpan.setAttribute).toHaveBeenCalledWith('attr3', true);
    });

    it('should handle no active span gracefully', () => {
      jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

      expect(() => {
        addSpanAttributes({ 'test': 'value' });
      }).not.toThrow();
    });
  });

  describe('addSpanAttribute', () => {
    it('should add single attribute to current span', () => {
      addSpanAttribute('single.attr', 'value');
      expect(mockSpan.setAttribute).toHaveBeenCalledWith('single.attr', 'value');
    });

    it('should handle no active span gracefully', () => {
      jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

      expect(() => {
        addSpanAttribute('test', 'value');
      }).not.toThrow();
    });
  });

  describe('addSpanEvent', () => {
    it('should add event to current span', () => {
      addSpanEvent('user.action', { 'action': 'click', 'element': 'button' });

      expect(mockSpan.addEvent).toHaveBeenCalledWith('user.action', {
        'action': 'click',
        'element': 'button',
      });
    });

    it('should add event without attributes', () => {
      addSpanEvent('simple.event');
      expect(mockSpan.addEvent).toHaveBeenCalledWith('simple.event', undefined);
    });

    it('should handle no active span gracefully', () => {
      jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

      expect(() => {
        addSpanEvent('test.event');
      }).not.toThrow();
    });
  });

  describe('recordSpanException', () => {
    it('should record exception on current span', () => {
      const error = new Error('Test exception');
      recordSpanException(error);

      expect(mockSpan.recordException).toHaveBeenCalledWith(error);
    });

    it('should handle no active span gracefully', () => {
      jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

      expect(() => {
        recordSpanException(new Error('test'));
      }).not.toThrow();
    });
  });

  describe('setSpanStatus', () => {
    it('should set OK status', () => {
      setSpanStatus('ok');
      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: SpanStatusCode.OK,
        message: undefined,
      });
    });

    it('should set ERROR status with message', () => {
      setSpanStatus('error', 'Something went wrong');
      expect(mockSpan.setStatus).toHaveBeenCalledWith({
        code: SpanStatusCode.ERROR,
        message: 'Something went wrong',
      });
    });

    it('should handle no active span gracefully', () => {
      jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

      expect(() => {
        setSpanStatus('ok');
      }).not.toThrow();
    });
  });

  describe('SpanAttributes constants', () => {
    it('should have standard attribute keys', () => {
      expect(SpanAttributes.AGENT_ID).toBe('agent.id');
      expect(SpanAttributes.LLM_PROVIDER).toBe('llm.provider');
      expect(SpanAttributes.TOOL_NAME).toBe('tool.name');
      expect(SpanAttributes.TENANT_ID).toBe('tenant.id');
    });
  });

  describe('SpanNames constants', () => {
    it('should have standard span names', () => {
      expect(SpanNames.AGENT_HANDLE_MESSAGE).toBe('agent.handleMessage');
      expect(SpanNames.LLM_CHAT).toBe('llm.chat');
      expect(SpanNames.TOOL_EXECUTE).toBe('tool.execute');
      expect(SpanNames.RAG_RETRIEVE).toBe('rag.retrieve');
    });
  });

  describe('Integration scenarios', () => {
    it('should handle nested spans', async () => {
      const outerResult = await withSpan('outer', async (outerSpan) => {
        outerSpan.setAttribute('level', 'outer');

        const innerResult = await withSpan('inner', async (innerSpan) => {
          innerSpan.setAttribute('level', 'inner');
          return 'inner-value';
        });

        return innerResult;
      });

      expect(outerResult).toBe('inner-value');
      expect(mockTracer.startSpan).toHaveBeenCalledTimes(2);
      expect(mockSpan.end).toHaveBeenCalledTimes(2);
    });

    it('should propagate errors through nested spans', async () => {
      const error = new Error('Nested error');

      await expect(
        withSpan('outer', async () => {
          await withSpan('inner', async () => {
            throw error;
          });
        }),
      ).rejects.toThrow('Nested error');

      // Both spans should record the error
      expect(mockSpan.recordException).toHaveBeenCalledTimes(2);
      expect(mockSpan.end).toHaveBeenCalledTimes(2);
    });

    it('should allow adding attributes to parent span from child context', async () => {
      await withSpan('parent', async () => {
        addSpanAttribute('parent.attr', 'from-parent');

        await withSpan('child', async () => {
          // This adds to the child span since it's the active one
          addSpanAttribute('child.attr', 'from-child');
        });

        // Back to parent context
        addSpanAttribute('parent.attr2', 'after-child');
      });

      expect(mockSpan.setAttribute).toHaveBeenCalled();
    });
  });

  describe('Trace context propagation', () => {
    describe('injectTraceContext', () => {
      it('should inject trace context into headers', () => {
        const headers: Record<string, string> = {};
        jest.spyOn(propagation, 'inject').mockImplementation(() => {});

        injectTraceContext(headers);

        expect(propagation.inject).toHaveBeenCalledWith(expect.anything(), headers);
      });

      it('should work with existing headers', () => {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        jest.spyOn(propagation, 'inject').mockImplementation(() => {});

        injectTraceContext(headers);

        expect(propagation.inject).toHaveBeenCalled();
        expect(headers['Content-Type']).toBe('application/json');
      });
    });

    describe('extractTraceContext', () => {
      it('should extract trace context from headers', () => {
        const headers = { traceparent: '00-trace-id-span-id-01' };
        const mockContext = {} as any;
        jest.spyOn(propagation, 'extract').mockReturnValue(mockContext);

        const result = extractTraceContext(headers);

        expect(result).toBe(mockContext);
        expect(propagation.extract).toHaveBeenCalledWith(expect.anything(), headers);
      });

      it('should handle array header values', () => {
        const headers = { traceparent: ['00-trace-id-span-id-01'] };
        jest.spyOn(propagation, 'extract').mockReturnValue({} as any);

        extractTraceContext(headers);

        expect(propagation.extract).toHaveBeenCalled();
      });
    });

    describe('getTraceId', () => {
      it('should return trace ID from active span', () => {
        mockSpan.spanContext.mockReturnValue({
          traceId: '123abc',
          spanId: '456def',
          traceFlags: 1,
        } as any);

        const traceId = getTraceId();

        expect(traceId).toBe('123abc');
      });

      it('should return undefined when no span is active', () => {
        jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

        const traceId = getTraceId();

        expect(traceId).toBeUndefined();
      });
    });

    describe('getSpanId', () => {
      it('should return span ID from active span', () => {
        mockSpan.spanContext.mockReturnValue({
          traceId: '123abc',
          spanId: '456def',
          traceFlags: 1,
        } as any);

        const spanId = getSpanId();

        expect(spanId).toBe('456def');
      });

      it('should return undefined when no span is active', () => {
        jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

        const spanId = getSpanId();

        expect(spanId).toBeUndefined();
      });
    });

    describe('isSpanSampled', () => {
      it('should return true when span is sampled', () => {
        mockSpan.spanContext.mockReturnValue({
          traceId: '123abc',
          spanId: '456def',
          traceFlags: 1, // Sampled bit set
        } as any);

        const sampled = isSpanSampled();

        expect(sampled).toBe(true);
      });

      it('should return false when span is not sampled', () => {
        mockSpan.spanContext.mockReturnValue({
          traceId: '123abc',
          spanId: '456def',
          traceFlags: 0, // Sampled bit not set
        } as any);

        const sampled = isSpanSampled();

        expect(sampled).toBe(false);
      });

      it('should return false when no span is active', () => {
        jest.spyOn(trace, 'getSpan').mockReturnValue(undefined);

        const sampled = isSpanSampled();

        expect(sampled).toBe(false);
      });
    });
  });
});
