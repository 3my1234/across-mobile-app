import {CrossedPrice} from './CrossedPrice';
import {ProviderIdentity} from "./ProviderIdentity";
import { useTheme, useThemedStyles, ThemedText as Text } from "./ThemeProvider";
import React from "react";
import {View,  Pressable, StyleSheet} from "react-native";
import { Product } from "./types";
import { priceMoney } from "./utils";
import { ResilientImage } from "./ResilientImage";
import { ReviewStars } from "./ReviewStars";

interface Props {
  product: Product;
  cartQuantity: number;
  onPress: () => void;
  onAdd?: () => void;
  // Lists without review numbers (recommendations) leave out the stars rather than show "New".
  hideRating?: boolean;
  // A paid advert placed among the products: green edge and a "Sponsored" tag.
  sponsored?: boolean;
}

// A small tile for three-across grids: photo, name, price, the business with its plan
// badge, and stars. The long description is on the product page, not here.
export function ProductCard({ product, onPress, hideRating = false, sponsored = false }: Props) {
  const theme = useTheme();
  const styles = useThemedStyles(baseStyles);
  const currentPrice = Number(product.price);
  const comparePrice = Number(product.compare_at_price || 0);
  const discountPercent = comparePrice > currentPrice && comparePrice > 0
    ? Math.round(((comparePrice - currentPrice) / comparePrice) * 100)
    : 0;
  const soldOut = product.inventory_count !== undefined && product.inventory_count !== null && Number(product.inventory_count) <= 0;
  const where = typeof product.distance_km === "number" ? `${product.distance_km.toFixed(1)} km away`
    : product.fulfillment_mode === "merchant_cross_border" && product.stock_state !== "import_on_demand" && product.inventory_country_code ? `Ships from ${product.inventory_country_code}` : "";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${sponsored ? "Sponsored: " : ""}${product.title}, ${priceMoney(currentPrice, product.currency)}`} style={[styles.card, sponsored && {borderWidth: 1.5, borderColor: theme.color("#087B58", "borderColor")}]} onPress={onPress}>
      <View>
        <ResilientImage uris={product.image_urls} style={styles.image} resizeMode="cover" />
        {sponsored && <Text style={styles.sponsored}>Sponsored</Text>}
        {discountPercent > 0 && <Text style={styles.discountBadge} numberOfLines={1}>-{discountPercent}%</Text>}
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>{product.title}</Text>
        <View style={styles.priceCopy}>
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{priceMoney(currentPrice, product.currency)}</Text>
          {comparePrice > currentPrice && <CrossedPrice style={styles.compare} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{priceMoney(comparePrice, product.currency)}</CrossedPrice>}
        </View>
        <ProviderIdentity identity={product.provider_identity} dense/>
        {!hideRating && <View style={styles.ratingRow}>
          <ReviewStars rating={product.average_rating} size={10} />
          <Text style={styles.ratingText} numberOfLines={1}>{product.review_count > 0 ? `${product.average_rating.toFixed(1)} (${product.review_count})` : "New"}</Text>
        </View>}
        {(!!where || soldOut) && <Text style={soldOut ? styles.soldOut : styles.where} numberOfLines={1}>{soldOut ? "Sold out" : where}</Text>}
      </View>
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  card: { flex: 1, marginBottom: 4, overflow: "hidden", borderRadius: 10, backgroundColor: "#FFFFFF" },
  image: { width: "100%", aspectRatio: 1, backgroundColor: "#F0F0F0" },
  body: { paddingHorizontal: 6, paddingTop: 5, paddingBottom: 6, gap: 1 },
  title: { color: "#191919", fontSize: 12, fontWeight: "600", lineHeight: 16 },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  ratingText: { color: "#6F6F6F", fontSize: 10, fontWeight: "700", flexShrink: 1 },
  where: { color: "#12805F", fontSize: 10, fontWeight: "800" },
  soldOut: { color: "#B42332", fontSize: 10, fontWeight: "800" },
  priceCopy: {minWidth:0},
  price: { color: "#FF4747", fontSize: 13, fontWeight: "800" },
  compare: { minWidth: 0, color: "#C62828", fontSize: 10, fontWeight: "700", textDecorationLine: "line-through", textDecorationColor: "#C62828" },
  discountBadge: { position: "absolute", right: 4, top: 4, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1, overflow: "hidden", color: "#FFFFFF", backgroundColor: "#D71920", fontSize: 9, fontWeight: "900" },
  sponsored: { position: "absolute", left: 4, top: 4, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, overflow: "hidden", color: "#FFFFFF", backgroundColor: "#087B58", fontSize: 9, fontWeight: "800" },
});
