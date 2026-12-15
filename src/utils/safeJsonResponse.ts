/**
 * Safely parse a fetch Response body as JSON.
 * Handles non-JSON proxy/host error pages (e.g. "The page could not be found", HTML 404/502)
 * without throwing raw SyntaxError ("Unexpected token 'T'...").
 */
export async function parseApiJsonResponse<T extends object>(
  res: Response,
  fallbackErrorVi = 'Dịch vụ AI tạm thời không phản hồi hợp lệ. Vui lòng thử lại sau.'
): Promise<T & { error?: string }> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`${fallbackErrorVi} (Mã lỗi HTTP ${res.status})`);
    }
    return {} as T & { error?: string };
  }

  try {
    const parsed = JSON.parse(trimmed) as T & { error?: string };
    if (!res.ok) {
      throw new Error(
        typeof parsed?.error === 'string' && parsed.error.trim().length > 0
          ? parsed.error
          : `${fallbackErrorVi} (Mã lỗi HTTP ${res.status})`
      );
    }
    return parsed;
  } catch (err) {
    // Re-throw intentional API error raised above
    if (
      err instanceof Error &&
      !(err instanceof SyntaxError) &&
      !err.message.toLowerCase().includes('json')
    ) {
      throw err;
    }

    const lower = trimmed.toLowerCase();
    if (
      res.status === 404 ||
      lower.includes('page could not be found') ||
      lower.includes('cannot post') ||
      lower.includes('not found')
    ) {
      throw new Error(
        'Không tìm thấy API xử lý AI trên máy chủ hiện tại (404). Vui lòng chạy app qua máy chủ Node.js hoặc tải lại trang.'
      );
    }

    if (lower.startsWith('<') || lower.includes('<html')) {
      throw new Error(
        `Máy chủ trả về trang HTML thay vì dữ liệu JSON (HTTP ${res.status}). Vui lòng thử lại sau ít phút.`
      );
    }

    throw new Error(`${fallbackErrorVi} (HTTP ${res.status})`);
  }
}
