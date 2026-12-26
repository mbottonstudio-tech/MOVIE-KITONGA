const existingItem =
        idx >= 0 ? current[idx] : undefined;
      const mergedLink =
        access === "VIP"
          ? String(body.paymentLink ?? "").trim() ||
            (existingItem?.paymentLink as string | undefined) ||
            "palmpesa:auto"
          : String(body.paymentLink ?? "").trim();
      const normalizedEps = normalizeEpisodesPrices(
        pickEpisodes(body, existingItem),
        cleanPrice ?? (existingItem?.price as string | undefined),
        mergedLink
      );

      const record: Record<string, unknown> = {
        ...body,
        access,
        currency: "TZS",
        ...(cleanPrice !== undefined
          ? { price: cleanPrice, priceFormatted: formatPriceTzs(cleanPrice) }
          : {}),
        ...(access === "VIP" ? { paymentLink: mergedLink } : {}),
        ...(normalizedEps !== undefined ? { episodes: normalizedEps } : {}),
        id: String(body.id ?? `post_${Date.now()}`).trim(),
      };
