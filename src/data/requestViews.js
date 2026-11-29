export const REQUEST_VIEWS = {
  inventory: {
    subtitle:
      "Requests you sent to the owner. Stock count adjustments and DTR corrections appear here.",
    types: {
      "Stock count adjustment": "Item and new count, e.g. PPR PIPE 1 32mm to 152",
      "Damaged goods": "Item and quantity, e.g. FUSION MACHINE x1",
      "DTR correction": "Corrected time, e.g. 07:40 to 17:05",
      Other: "What do you need?",
    },
    samples: [
      {
        id: "D-1",
        text: "Stock count adjustment: FUSION MACHINE 6 pcs to 10 pcs",
        reason: "Delivery received but not yet encoded",
        status: "pending",
        sentAt: new Date(2026, 10, 27, 10, 5).toISOString(),
      },
      {
        id: "D-2",
        text: "Damaged goods: PPR PIPE 1 32mm x3",
        reason: "Cracked during unloading",
        status: "approved",
        sentAt: new Date(2026, 10, 26, 14, 20).toISOString(),
      },
    ],
  },
};