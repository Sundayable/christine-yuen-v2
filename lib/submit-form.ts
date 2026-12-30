/** Send a form as JSON. True only when the server says the inquiry was delivered. */
export async function submitForm(
  url: string,
  data: Record<string, FormDataEntryValue>,
): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.ok && (await res.json())?.ok === true;
  } catch (err) {
    console.error("form submit failed:", err);
    return false;
  }
}
