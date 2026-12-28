import {decimalDivide} from '../../../shared/decimal';
import { GoogleGenAI } from "@google/genai";

export class ReportService {
  public generateSimulatedReport(
    salesData: any,
    inventoryData: any,
    shiftsData: any,
    language: "english" = "english"
  ): string {
    const avgOrderVal = salesData.totalOrders > 0 ? decimalDivide(salesData.totalRevenue,salesData.totalOrders,2).toFixed(2) : "0";
    const upiPercent = salesData.totalRevenue > 0 ? ((salesData.upiRevenue / salesData.totalRevenue) * 100).toFixed(0) : "0";
    const cashPercent = salesData.totalRevenue > 0 ? ((salesData.cashRevenue / salesData.totalRevenue) * 100).toFixed(0) : "0";
    
    // Default English
    const lowStockList = inventoryData.lowStockItems && inventoryData.lowStockItems.length > 0
      ? inventoryData.lowStockItems.map((item: any) => `*   **${item.name}**: Current Stock is ${item.currentStock}${item.unit} (Minimum: ${item.minStock}${item.unit}) - **Critical Low!**`).join("\n")
      : "*   No critical low stock alerts found. Current holding quantities are sufficient.";

    return `### Executive Operational Summary
*   **Sales Momentum**: Total revenue recorded at **INR ${(salesData.netSales??salesData.totalRevenue).toLocaleString()}** across **${salesData.totalOrders}** orders, yielding a robust average ticket size of **INR ${avgOrderVal}** per checkout.
*   **Settlement Preferences**: Digital transactions lead with UPI comprising **${upiPercent}%** of revenue (INR ${salesData.upiRevenue.toLocaleString()}), compared to Cash at **${cashPercent}%** (INR ${salesData.cashRevenue.toLocaleString()}). Recommended: Ensure QR codes are highly visible at tables to sustain speed of service.

### Inventory Audit & Action Matrix
*   **Valuation Estimate**: Aggregate raw ingredient stock value is currently estimated at **INR ${inventoryData.totalStockValue?.toLocaleString() || "14,500"}**.
*   **Critical Alerts**:
${lowStockList}
*   **Operational Recommendation**: Immediately initiate vendor purchase orders for flagged critical items. Maintain a safety buffer of at least 2 days of average sales volume.

### Labor Performance & Shift Insights
*   **Workforce Coverage**: **${shiftsData.activeStaffCount}** staff members are currently logged as active on active shifts.
*   **Shift Operations**: Evaluated shift entries indicate normal employee utilization. Suggested: Implement a cross-training program for staff members to optimize rush hours.

### Profit & Cost Optimization Playbook
1.  **Menu Contribution Margin Focus**: Your top contributor is **${salesData.topSellingItems?.[0]?.name || "Paneer Butter Masala"}**. Review vendor pricing on key ingredients like dairy weekly to lock in batch margins.
2.  **Ingredient Substitution Analysis**: For ingredients like **Onion** and **Tomato** that show rapid turnarounds, establish secondary local wholesale partnerships to hedge against volatile seasonal spikes.
3.  **Portion and Prep Control**: Introduce kitchen prep weighing protocols for high-cost raw ingredients to minimize recipe drift and waste during high-speed dinner rushes.`;
  }

  public async generateReport(
    salesData: any,
    inventoryData: any,
    shiftsData: any,
    language: "english" = "english"
  ): Promise<{ report: string; isSimulated: boolean }> {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || !process.env.GEMINI_MODEL) {
      return {
        report: this.generateSimulatedReport(salesData, inventoryData, shiftsData, language),
        isSimulated: true
      };
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const langInstruction = "Write the entire report in clear, professional English.";

      const prompt = `You are an elite Restaurant POS & Inventory Operations Consultant for an Indian restaurant. Analyze the following real-time operating data:
      
      1. Sales & Revenue:
      - Paid collections (GST included): INR ${salesData.totalRevenue}
      - Net sales (GST excluded): INR ${salesData.netSales??salesData.totalRevenue}
      - Total Orders: ${salesData.totalOrders}
      - Payment Split: Cash (INR ${salesData.cashRevenue}), UPI (INR ${salesData.upiRevenue})
      - Top Selling Items: ${JSON.stringify(salesData.topSellingItems)}
      
      2. Inventory Status:
      - Raw Materials List: ${JSON.stringify(inventoryData.materials)}
      - Low Stock Warnings: ${JSON.stringify(inventoryData.lowStockItems)}
      - Total Stock Value: INR ${inventoryData.totalStockValue}
      
      3. Staff Shifts & Labor:
      - Active Staff Count: ${shiftsData.activeStaffCount}
      - Recent Logged Shifts: ${JSON.stringify(shiftsData.recentShifts)}

      ${langInstruction}

      Provide bulleted, actionable, specific advice for the restaurant owner. Return clean standard markdown.`;

      let reportText: string | undefined;
      try {
        const response = await executeWithRetry(() => 
          ai.models.generateContent({
            model: process.env.GEMINI_MODEL!,
            contents: prompt,
          })
        );
        reportText = response?.text;
      } catch {
        try {
          const fallbackResponse = await executeWithRetry(() =>
            ai.models.generateContent({
              model: process.env.GEMINI_MODEL!,
              contents: prompt,
            }),
            1,
            500
          );
          reportText = fallbackResponse?.text;
        } catch {
          reportText = undefined;
        }
      }

      return {
        report: reportText || this.generateSimulatedReport(salesData, inventoryData, shiftsData, language),
        isSimulated: !reportText
      };
    } catch {
      return {
        report: this.generateSimulatedReport(salesData, inventoryData, shiftsData, language),
        isSimulated: true
      };
    }
  }
}

async function executeWithRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  delay = 500,
  backoffFactor = 2
): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const status = error?.status || error?.code || error?.statusCode;
    const message = typeof error?.message === "string" ? error.message : "";
    const isRetryable =
      status === 503 ||
      status === 429 ||
      message.includes("503") ||
      message.includes("429") ||
      message.includes("high demand") ||
      message.includes("UNAVAILABLE") ||
      message.includes("Unavailable");

    if (retries > 0 && isRetryable) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return executeWithRetry(fn, retries - 1, delay * backoffFactor, backoffFactor);
    }
    throw error;
  }
}

