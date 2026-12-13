const RZP_SCRIPT_ID = "studeq-razorpay-checkout-js";
const RZP_SCRIPT_SRC = ["https://", "checkout.razorpay.com/v1/checkout.js"].join("");

export function loadRazorpayScript(timeoutMs = 10000) {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser environment."));
  }
  if (typeof window.Razorpay === "function") {
    return Promise.resolve(window.Razorpay);
  }

  return new Promise((resolve, reject) => {
    const existing = document.getElementById(RZP_SCRIPT_ID);
    const timer = setTimeout(() => {
      reject(
        new Error(
          "Razorpay Checkout timed out while loading. Please disable ad-blockers or check your network and retry."
        )
      );
    }, timeoutMs);

    const onLoad = () => {
      clearTimeout(timer);
      if (typeof window.Razorpay === "function") {
        resolve(window.Razorpay);
      } else {
        reject(new Error("Razorpay Checkout loaded but SDK was unavailable."));
      }
    };

    const onError = () => {
      clearTimeout(timer);
      reject(new Error("Could not load Razorpay Checkout script. Check your internet connection."));
    };

    if (existing) {
      existing.addEventListener("load", onLoad, { once: true });
      existing.addEventListener("error", onError, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = RZP_SCRIPT_ID;
    script.src = RZP_SCRIPT_SRC;
    script.async = true;
    script.onload = onLoad;
    script.onerror = onError;
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout({ order, user }) {
  const RazorpayCtor = await loadRazorpayScript();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    const options = {
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency || "INR",
      name: "StudeQ",
      description: `${order.planName || "StudeQ Credits"} (incl. ${order.gstRatePercent || 18}% GST)`,
      order_id: order.orderId,
      prefill: {
        name: user?.name || "",
        email: user?.email || "",
      },
      notes: {
        receiptNumber: order.receiptNumber || "",
      },
      theme: {
        color: "#7c3aed",
      },
      handler: (response) => {
        finish({ status: "success", response });
      },
      modal: {
        ondismiss: () => {
          finish({ status: "dismissed" });
        },
      },
    };

    try {
      const rzp = new RazorpayCtor(options);
      if (typeof rzp.on === "function") {
        rzp.on("payment.failed", (resp) => {
          finish({
            status: "failed",
            error:
              resp?.error?.description ||
              resp?.error?.reason ||
              "Payment failed at Razorpay. No credits were charged.",
          });
        });
      }
      rzp.open();
    } catch (err) {
      finish({
        status: "failed",
        error: err?.message || "Could not launch Razorpay Checkout modal.",
      });
    }
  });
}
