type FormTest = { id: string; fail: boolean };
export function formTest(req: { headers: Record<string, string> }): FormTest | null;
export function formCheck(key?: string): Promise<{ check: string; deployment: string; mail: boolean }>;
export function deliverInquiry(opts: {
  form: string;
  mail: { from: string; to: string; subject: string; text: string; reply_to?: string };
  resendKey: string;
  same: string[];
  test: FormTest | null;
}): Promise<{ ok: boolean; saved: boolean; id: string }>;
