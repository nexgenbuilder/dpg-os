# Supplier handoff for signed demo jobs

Open the demo project, select Work orders, open Material lists and expand Supplier handoff on a signed list. The original quantities remain visible if the catalog is unavailable. Use Recheck after an administrator reviews new source documents.

The authorized personal agent can use read_cost_workspace with the following fields.

| Field | Value |
| --- | --- |
| mode | supply_plan |
| query | Project UUID obtained from project discovery |
| document_id | Empty string |
| offset | Start at 0 and advance by 30 until a page contains fewer than 30 results |

Only signed lists for DEMO-P- projects qualify. Each result is one signed requirement. The result can include lists already sent to a vendor. Check the current list, open orders, project allocations, returns and available stock before purchasing. Never turn the result directly into orders or supplier messages.

- For direct matches use the signed quantity. Packaged matches round each line up to a whole package and report the surplus. Totals exclude any additional waste allowance. Consider sharing excess between lines before consolidating an order.
- For unresolved results report the reason. Obtain evidence for missing suppliers, SKUs, units or packaging. Never infer a SKU from free text. A supplier alias can be reused after approval. A conflicting alias or multiple pack mappings require review.
- To resolve a missing mapping, use the evidence queue, catalog and existing mappings. An authorized agent can propose a mapping from a shared source through propose_cost_mapping. An administrator reviews the original document and conversion before approval. Recheck the handoff and compare source_review with the reviewed mapping.
- No supplier costs, document contents, approvals, purchasing writes or payment authority are added by this view. The comparison is calculated from the current approved catalog, not a frozen purchase order.

Install field-supply-plan.sql after cost-workspace.sql and field-list-guard.sql. The native regression uses synthetic data and compares staff and agent results.

## Delivery and returns

Install field-fulfillment.sql after field-supply-plan.sql. Staff with both project and inventory write access can open one internal request per verified signed demo line, then record external orders, deliveries, returns and supplier credit quantities with reference numbers. No order is transmitted. Request revisions and accounting entries are outside this workflow.

Agents can read progress through read_cost_workspace with supply_plan. Use the original request mapping for outstanding deliveries. If the current mapping differs, flag it for review before further ordering. Report outstanding orders separately from undelivered quantities. Returns reduce net deliveries and open a credit balance in purchase units. They do not automatically trigger replacements or indicate installed quantities. Recent history shows up to ten events.
