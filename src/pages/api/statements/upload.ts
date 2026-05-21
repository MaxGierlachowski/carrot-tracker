import type { APIRoute } from "astro";
import { parseCSV, canParseCSV } from "@/lib/parsers/csvParser";
import { matchTransactions, suggestCategory } from "@/lib/transaction-matcher";
import type { ColumnMapping } from "@/lib/parsers/types";
import { resolveMerchant } from "@/lib/merchants/resolution";

export const POST: APIRoute = async ({ request, locals }) => {
	const { supabase, user } = locals;

	if (!user) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	try {
		const formData = await request.formData();
		const file = formData.get("file") as File | null;

		if (!file) {
			return new Response(JSON.stringify({ error: "No file provided" }), {
				status: 400,
				headers: { "Content-Type": "application/json" },
			});
		}

		// Validate file size (5MB limit)
		const maxSize = 5 * 1024 * 1024;
		if (file.size > maxSize) {
			return new Response(
				JSON.stringify({ error: "File size exceeds 5MB limit" }),
				{ status: 400, headers: { "Content-Type": "application/json" } },
			);
		}

		// Validate file type
		if (!canParseCSV(file)) {
			return new Response(
				JSON.stringify({
					error: "Invalid file type. Please upload a CSV file.",
				}),
				{ status: 400, headers: { "Content-Type": "application/json" } },
			);
		}

		// Parse optional parameters
		const dateFormat = formData.get("dateFormat") as string | undefined;
		const columnMappingJson = formData.get("columnMapping") as string | undefined;
		const columnMapping: ColumnMapping | undefined = columnMappingJson
			? JSON.parse(columnMappingJson)
			: undefined;
		const accountIdParam = formData.get("accountId") as string | undefined;
		const accountId = accountIdParam ? parseInt(accountIdParam, 10) : undefined;

		// Parse the CSV
		const parsedDocument = await parseCSV(file, {
			dateFormat,
			columnMapping,
		});

		// If auto-detection failed, return the raw data for manual mapping
		if (parsedDocument.transactions.length === 0 && parsedDocument.errors.length > 0) {
			const hasMappingError = parsedDocument.errors.some((e) =>
				e.message.includes("auto-detect"),
			);

			if (hasMappingError) {
				return new Response(
					JSON.stringify({
						data: {
							requiresMapping: true,
							headers: parsedDocument.rawHeaders,
							sampleRows: parsedDocument.sampleRows,
							errors: parsedDocument.errors,
						},
					}),
					{ status: 200, headers: { "Content-Type": "application/json" } },
				);
			}
		}

		// Match transactions against existing expenses and incomes
		const matchResult = await matchTransactions(
			supabase,
			user.id,
			parsedDocument.transactions,
			accountId,
		);

		// Resolve merchants for preview (without creating in DB)
		const resolveMerchantPreview = (description: string) => {
			const resolved = resolveMerchant(description);
			return {
				name: resolved.name,
				confidence: resolved.confidence,
			};
		};

		return new Response(
			JSON.stringify({
				data: {
					totalTransactions: matchResult.totalTransactions,
					matched: matchResult.matched.map((m) => ({
						...m,
						merchant: resolveMerchantPreview(m.csvTransaction.description),
					})),
					newExpenses: matchResult.newExpenses.map((t) => ({
						...t,
						suggestedCategory: suggestCategory(t.description, false),
						merchant: resolveMerchantPreview(t.description),
					})),
					newIncomes: matchResult.newIncomes.map((t) => ({
						...t,
						suggestedCategory: suggestCategory(t.description, true),
						merchant: resolveMerchantPreview(t.description),
					})),
					ignored: matchResult.ignored,
					errors: [...parsedDocument.errors, ...matchResult.errors],
					detectedMapping: parsedDocument.detectedMapping,
				},
			}),
			{ status: 200, headers: { "Content-Type": "application/json" } },
		);
	} catch (error) {
		console.error("Error processing statement:", error);
		const message = error instanceof Error ? error.message : "Unknown error";
		return new Response(JSON.stringify({ error: message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
};
