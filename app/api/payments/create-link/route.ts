const handlePayVipClick = async (movie: MovieItem, amountTzs: number) => {
  const exactPrice = parseExactPrice(movie.price) || amountTzs;
  if (exactPrice <= 0) {
    setPaymentNotice(
      isEn
        ? "Set a valid VIP price in Admin first."
        : "Weka bei halali ya VIP kwenye Admin kwanza."
    );
    return;
  }

  const customerRef = memberAccount?.memberKey
    ? `${memberAccount.memberKey}_${String(movie.id)}`
    : `CUST_${String(movie.id)}`;

  let order: PendingPaymentOrder = {
    orderId: `MK_${String(movie.id)}_${Date.now()}`,
    customerRef,
    amount: exactPrice,
    updatedAt: Date.now(),
  };

  let checkoutUrl = (movie.paymentLink || "").trim();

  try {
    const res = await fetch("/api/payments/create-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId: movie.id,
        movieTitle: movie.title,
        orderId: order.orderId,
        customerRef,
        amount: exactPrice,
        customerPhone: memberAccount?.identifier || undefined,
        fallbackPaymentLink: checkoutUrl || undefined,
      }),
      cache: "no-store",
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.orderId) order.orderId = String(data.orderId);
      if (data?.amount) order.amount = Number(data.amount) || exactPrice;
      if (data?.checkoutUrl) checkoutUrl = String(data.checkoutUrl);
    }
  } catch {}

  setPaymentOrders((prev) => {
    const next = { ...prev, [String(movie.id)]: order };
    savePaymentOrders(next);
    return next;
  });

  setPaymentNotice(
    isEn
      ? `Payment ready for ${order.amount.toLocaleString()} TZS (${order.orderId}). Checking automatically...`
      : `Malipo ya ${order.amount.toLocaleString()} TZS yameandaliwa (${order.orderId}). Tunakagua kiotomatiki...`
  );

  startAutoVerifyForMovie(movie, order);

  if (
    checkoutUrl &&
    (checkoutUrl.startsWith("http://") || checkoutUrl.startsWith("https://"))
  ) {
    window.open(checkoutUrl, "_blank", "noopener,noreferrer");
    return;
  }

  engagementSectionRef.current?.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
};
