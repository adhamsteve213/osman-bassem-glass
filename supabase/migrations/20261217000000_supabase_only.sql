CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT "id"
  FROM public."User"
  WHERE "supabaseId" = auth.uid()::text
    AND "isActive" = true
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(permission_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."User" AS app_user
    WHERE app_user."supabaseId" = auth.uid()::text
      AND app_user."isActive" = true
      AND (
        app_user."role" = 'SUPER_ADMIN'::public."UserRole"
        OR (
          app_user."role" = 'ADMIN'::public."UserRole"
          AND EXISTS (
            SELECT 1
            FROM public."AdminGrant" AS grant_row
            WHERE grant_row."userId" = app_user."id"
              AND grant_row."permission"::text = permission_name
          )
        )
      )
  )
$$;

REVOKE ALL ON FUNCTION public.current_app_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_admin_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_app_user_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(text) TO anon, authenticated;

ALTER TABLE public."Product"
  ADD CONSTRAINT "Product_price_range_check"
  CHECK ("price" >= 0 AND "price" <= 99999999.99);
ALTER TABLE public."Product"
  ADD CONSTRAINT "Product_compareAtPrice_range_check"
  CHECK ("compareAtPrice" IS NULL OR ("compareAtPrice" >= 0 AND "compareAtPrice" <= 99999999.99));
ALTER TABLE public."Product"
  ADD CONSTRAINT "Product_stock_range_check"
  CHECK ("stock" BETWEEN 0 AND 1000000);
ALTER TABLE public."Category"
  ADD CONSTRAINT "Category_sortOrder_nonnegative_check"
  CHECK ("sortOrder" >= 0);
ALTER TABLE public."AboutSection"
  ADD CONSTRAINT "AboutSection_sortOrder_nonnegative_check"
  CHECK ("sortOrder" >= 0);
ALTER TABLE public."SocialLink"
  ADD CONSTRAINT "SocialLink_sortOrder_nonnegative_check"
  CHECK ("sortOrder" >= 0);
ALTER TABLE public."StoreSettings"
  ADD CONSTRAINT "StoreSettings_deliveryFee_range_check"
  CHECK (
    "deliveryFeeCairo" BETWEEN 0 AND 50000
    AND "deliveryFeeGiza" BETWEEN 0 AND 50000
    AND ("freeDeliveryAbove" IS NULL OR "freeDeliveryAbove" BETWEEN 0 AND 99999999.99)
  );

UPDATE public."User" AS app_user
SET "supabaseId" = auth_user.id::text,
    "updatedAt" = now()
FROM auth.users AS auth_user
WHERE app_user."supabaseId" IS NULL
  AND lower(app_user."email") = lower(auth_user.email);

CREATE OR REPLACE FUNCTION public.create_app_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  profile_name text;
BEGIN
  profile_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );
  profile_name := left(profile_name, 160);

  INSERT INTO public."User" (
    "id", "name", "email", "phone", "supabaseId", "role",
    "isPrimarySuperAdmin", "isActive", "emailVerifiedAt", "createdAt", "updatedAt"
  )
  VALUES (
    new.id::text,
    profile_name,
    lower(new.email),
    left(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), 32),
    new.id::text,
    'CUSTOMER',
    false,
    true,
    new.email_confirmed_at,
    now(),
    now()
  )
  ON CONFLICT ("email") DO UPDATE
    SET "supabaseId" = excluded."supabaseId",
        "updatedAt" = now();

  RETURN new;
END
$$;

DROP TRIGGER IF EXISTS create_app_profile_after_auth_signup ON auth.users;
CREATE TRIGGER create_app_profile_after_auth_signup
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_app_profile_for_auth_user();

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;

CREATE POLICY "public active categories" ON public."Category"
  FOR SELECT TO anon, authenticated
  USING (
    "isActive"
    OR public.has_admin_permission('CATEGORIES_READ')
    OR public.has_admin_permission('PRODUCTS_READ')
    OR public.has_admin_permission('ANALYTICS_READ')
  );
CREATE POLICY "category admin insert" ON public."Category"
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('CATEGORIES_CREATE'));
CREATE POLICY "category admin update" ON public."Category"
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('CATEGORIES_UPDATE'))
  WITH CHECK (public.has_admin_permission('CATEGORIES_UPDATE'));
CREATE POLICY "category admin delete" ON public."Category"
  FOR DELETE TO authenticated
  USING (public.has_admin_permission('CATEGORIES_DELETE'));

CREATE POLICY "public active products" ON public."Product"
  FOR SELECT TO anon, authenticated
  USING (
    (
      "isActive"
      AND EXISTS (
        SELECT 1 FROM public."Category" category
        WHERE category."id" = "Product"."categoryId" AND category."isActive"
      )
    )
    OR public.has_admin_permission('PRODUCTS_READ')
    OR public.has_admin_permission('ANALYTICS_READ')
  );
CREATE POLICY "product admin insert" ON public."Product"
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('PRODUCTS_CREATE'));
CREATE POLICY "product admin update" ON public."Product"
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('PRODUCTS_UPDATE'))
  WITH CHECK (public.has_admin_permission('PRODUCTS_UPDATE'));
CREATE POLICY "product admin delete" ON public."Product"
  FOR DELETE TO authenticated
  USING (public.has_admin_permission('PRODUCTS_DELETE'));

CREATE POLICY "public active about sections" ON public."AboutSection"
  FOR SELECT TO anon, authenticated
  USING ("isActive" OR public.has_admin_permission('ABOUT_READ'));
CREATE POLICY "about admin insert" ON public."AboutSection"
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('ABOUT_CREATE'));
CREATE POLICY "about admin update" ON public."AboutSection"
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('ABOUT_UPDATE'))
  WITH CHECK (public.has_admin_permission('ABOUT_UPDATE'));
CREATE POLICY "about admin delete" ON public."AboutSection"
  FOR DELETE TO authenticated
  USING (public.has_admin_permission('ABOUT_DELETE'));

CREATE POLICY "public contact read" ON public."ContactInfo"
  FOR SELECT TO anon, authenticated
  USING ("key" = 'main' OR public.has_admin_permission('CONTACT_READ'));
CREATE POLICY "contact admin insert" ON public."ContactInfo"
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('CONTACT_CREATE'));
CREATE POLICY "contact admin update" ON public."ContactInfo"
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('CONTACT_UPDATE'))
  WITH CHECK (public.has_admin_permission('CONTACT_UPDATE'));
CREATE POLICY "contact admin delete" ON public."ContactInfo"
  FOR DELETE TO authenticated
  USING (public.has_admin_permission('CONTACT_DELETE'));

CREATE POLICY "public active social links" ON public."SocialLink"
  FOR SELECT TO anon, authenticated
  USING ("isActive" OR public.has_admin_permission('SOCIAL_READ'));
CREATE POLICY "social admin insert" ON public."SocialLink"
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('SOCIAL_CREATE'));
CREATE POLICY "social admin update" ON public."SocialLink"
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('SOCIAL_UPDATE'))
  WITH CHECK (public.has_admin_permission('SOCIAL_UPDATE'));
CREATE POLICY "social admin delete" ON public."SocialLink"
  FOR DELETE TO authenticated
  USING (public.has_admin_permission('SOCIAL_DELETE'));

CREATE POLICY "public store settings read" ON public."StoreSettings"
  FOR SELECT TO anon, authenticated
  USING ("id" = 'store' OR public.has_admin_permission('SETTINGS_READ'));
CREATE POLICY "settings admin insert" ON public."StoreSettings"
  FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_permission('SETTINGS_UPDATE'));
CREATE POLICY "settings admin update" ON public."StoreSettings"
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('SETTINGS_UPDATE'))
  WITH CHECK (public.has_admin_permission('SETTINGS_UPDATE'));

CREATE POLICY "user profile read" ON public."User"
  FOR SELECT TO authenticated
  USING (
    "id" = public.current_app_user_id()
    OR ("role" = 'CUSTOMER'::public."UserRole" AND public.has_admin_permission('CUSTOMERS_READ'))
    OR ( "role" IN ('ADMIN'::public."UserRole", 'SUPER_ADMIN'::public."UserRole")
      AND public.has_admin_permission('ADMINS_READ'))
    OR public.has_admin_permission('ANALYTICS_READ')
  );

CREATE POLICY "admin grants read" ON public."AdminGrant"
  FOR SELECT TO authenticated
  USING (
    "userId" = public.current_app_user_id()
    OR public.has_admin_permission('ADMINS_READ')
  );

CREATE POLICY "wishlist owner read" ON public."WishlistItem"
  FOR SELECT TO authenticated
  USING ("userId" = public.current_app_user_id());
CREATE POLICY "wishlist owner insert" ON public."WishlistItem"
  FOR INSERT TO authenticated
  WITH CHECK (
    "userId" = public.current_app_user_id()
    AND EXISTS (
      SELECT 1 FROM public."Product" product
      JOIN public."Category" category ON category."id" = product."categoryId"
      WHERE product."id" = "WishlistItem"."productId"
        AND product."isActive" AND category."isActive"
    )
  );
CREATE POLICY "wishlist owner delete" ON public."WishlistItem"
  FOR DELETE TO authenticated
  USING ("userId" = public.current_app_user_id());

CREATE POLICY "address owner read" ON public."Address"
  FOR SELECT TO authenticated
  USING ("userId" = public.current_app_user_id());
CREATE POLICY "address owner update" ON public."Address"
  FOR UPDATE TO authenticated
  USING ("userId" = public.current_app_user_id())
  WITH CHECK ("userId" = public.current_app_user_id());
CREATE POLICY "address owner delete" ON public."Address"
  FOR DELETE TO authenticated
  USING ("userId" = public.current_app_user_id());

CREATE POLICY "order owner and admin read" ON public."Order"
  FOR SELECT TO authenticated
  USING (
    "userId" = public.current_app_user_id()
    OR public.has_admin_permission('ORDERS_READ')
    OR public.has_admin_permission('ANALYTICS_READ')
  );
CREATE POLICY "order items owner and admin read" ON public."OrderItem"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public."Order" store_order
      WHERE store_order."id" = "OrderItem"."orderId"
        AND (
          store_order."userId" = public.current_app_user_id()
          OR public.has_admin_permission('ORDERS_READ')
          OR public.has_admin_permission('ANALYTICS_READ')
        )
    )
  );
CREATE POLICY "payment owner and admin read" ON public."Payment"
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public."Order" store_order
      WHERE store_order."id" = "Payment"."orderId"
        AND (
          store_order."userId" = public.current_app_user_id()
          OR public.has_admin_permission('ORDERS_READ')
          OR public.has_admin_permission('ANALYTICS_READ')
        )
    )
  );

CREATE POLICY "audit admin read" ON public."AuditLog"
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('ANALYTICS_READ'));

CREATE OR REPLACE FUNCTION public.create_catalog_product(product_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  created_product public."Product"%ROWTYPE;
BEGIN
  IF NOT public.has_admin_permission('PRODUCTS_CREATE') THEN
    RAISE EXCEPTION 'Permission denied.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public."Product" WHERE "isDemo" = true;

  INSERT INTO public."Product" (
    "id", "nameEn", "nameAr", "descriptionEn", "descriptionAr", "sku",
    "price", "compareAtPrice", "stock", "imageUrl", "isActive", "isDemo",
    "categoryId", "createdAt", "updatedAt"
  )
  VALUES (
    gen_random_uuid()::text,
    product_input ->> 'nameEn',
    product_input ->> 'nameAr',
    coalesce(product_input ->> 'descriptionEn', ''),
    coalesce(product_input ->> 'descriptionAr', ''),
    nullif(product_input ->> 'sku', ''),
    (product_input ->> 'price')::numeric(65,30),
    nullif(product_input ->> 'compareAtPrice', '')::numeric(65,30),
    (product_input ->> 'stock')::integer,
    product_input ->> 'imageUrl',
    coalesce((product_input ->> 'isActive')::boolean, true),
    false,
    product_input ->> 'categoryId',
    now(),
    now()
  )
  RETURNING * INTO created_product;

  RETURN to_jsonb(created_product);
END
$$;

CREATE OR REPLACE FUNCTION public.place_store_order(
  order_items jsonb,
  order_payment_method text,
  delivery_address jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  app_user public."User"%ROWTYPE;
  store_settings public."StoreSettings"%ROWTYPE;
  address_row public."Address"%ROWTYPE;
  order_row public."Order"%ROWTYPE;
  product_row public."Product"%ROWTYPE;
  item jsonb;
  item_quantity integer;
  item_product_id text;
  subtotal numeric(12,2) := 0;
  delivery_fee numeric(12,2);
  order_total numeric(12,2);
  order_id text := gen_random_uuid()::text;
  address_id text := gen_random_uuid()::text;
  order_number text;
BEGIN
  SELECT * INTO app_user
  FROM public."User"
  WHERE "id" = public.current_app_user_id();

  IF NOT FOUND OR app_user."role" <> 'CUSTOMER'::public."UserRole" THEN
    RAISE EXCEPTION 'Only customer accounts can place orders.' USING ERRCODE = '42501';
  END IF;
  IF order_items IS NULL OR jsonb_typeof(order_items) IS DISTINCT FROM 'array'
    OR jsonb_array_length(order_items) < 1 OR jsonb_array_length(order_items) > 50 THEN
    RAISE EXCEPTION 'Provide between 1 and 50 order items.';
  END IF;
  IF order_payment_method NOT IN ('CARD', 'VODAFONE_CASH', 'CASH_ON_DELIVERY') THEN
    RAISE EXCEPTION 'Unsupported payment method.';
  END IF;
  IF delivery_address ->> 'governorate' NOT IN ('CAIRO', 'GIZA')
    OR length(trim(coalesce(delivery_address ->> 'city', ''))) NOT BETWEEN 2 AND 100
    OR length(trim(coalesce(delivery_address ->> 'street', ''))) NOT BETWEEN 3 AND 255
    OR length(trim(coalesce(delivery_address ->> 'building', ''))) > 80
    OR length(trim(coalesce(delivery_address ->> 'phone', ''))) NOT BETWEEN 7 AND 32 THEN
    RAISE EXCEPTION 'A valid Cairo or Giza delivery address is required.';
  END IF;

  SELECT * INTO store_settings
  FROM public."StoreSettings"
  WHERE "id" = 'store';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Store delivery settings are not configured.';
  END IF;

  INSERT INTO public."Address" (
    "id", "userId", "label", "governorate", "city", "street", "building",
    "phone", "isDefault", "createdAt", "updatedAt"
  )
  VALUES (
    address_id, app_user."id", 'Checkout',
    (delivery_address ->> 'governorate')::public."Governorate",
    trim(delivery_address ->> 'city'),
    trim(delivery_address ->> 'street'),
    nullif(trim(delivery_address ->> 'building'), ''),
    trim(delivery_address ->> 'phone'),
    false, now(), now()
  )
  RETURNING * INTO address_row;

  FOR item IN SELECT value FROM jsonb_array_elements(order_items)
  LOOP
    item_product_id := item ->> 'productId';
    item_quantity := (item ->> 'quantity')::integer;
    IF item_product_id IS NULL OR item_quantity < 1 OR item_quantity > 100 THEN
      RAISE EXCEPTION 'Each item must have a valid product and quantity.';
    END IF;

    SELECT product.* INTO product_row
    FROM public."Product" product
    JOIN public."Category" category ON category."id" = product."categoryId"
    WHERE product."id" = item_product_id
      AND product."isActive" = true
      AND category."isActive" = true
    FOR UPDATE OF product;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'One or more selected products are no longer available.';
    END IF;
    IF product_row."stock" < item_quantity THEN
      RAISE EXCEPTION '% does not have enough stock.', product_row."nameEn";
    END IF;

    UPDATE public."Product"
    SET "stock" = "stock" - item_quantity, "updatedAt" = now()
    WHERE "id" = product_row."id";

    subtotal := subtotal + round(product_row."price" * 100) / 100 * item_quantity;
  END LOOP;

  IF store_settings."freeDeliveryAbove" IS NOT NULL AND subtotal >= store_settings."freeDeliveryAbove" THEN
    delivery_fee := 0;
  ELSIF address_row."governorate" = 'CAIRO'::public."Governorate" THEN
    delivery_fee := store_settings."deliveryFeeCairo";
  ELSE
    delivery_fee := store_settings."deliveryFeeGiza";
  END IF;
  order_total := subtotal + delivery_fee;
  order_number := 'BG-' || upper(to_char(now(), 'YYMMDDHH24MISS')) || '-' || upper(substr(gen_random_uuid()::text, 1, 8));

  INSERT INTO public."Order" (
    "id", "orderNumber", "userId", "addressId", "status", "paymentMethod",
    "subtotal", "deliveryFee", "total", "customerName", "customerEmail",
    "customerPhone", "governorate", "deliveryAddress", "createdAt", "updatedAt"
  )
  VALUES (
    order_id, order_number, app_user."id", address_row."id",
    CASE WHEN order_payment_method = 'CASH_ON_DELIVERY' THEN 'PROCESSING'::public."OrderStatus"
      ELSE 'PENDING_PAYMENT'::public."OrderStatus" END,
    order_payment_method::public."PaymentMethod",
    subtotal, delivery_fee, order_total, app_user."name", app_user."email",
    address_row."phone", address_row."governorate",
    concat_ws(', ', address_row."city", address_row."street", address_row."building"),
    now(), now()
  )
  RETURNING * INTO order_row;

  FOR item IN SELECT value FROM jsonb_array_elements(order_items)
  LOOP
    SELECT * INTO product_row FROM public."Product" WHERE "id" = item ->> 'productId';
    INSERT INTO public."OrderItem" (
      "id", "orderId", "productId", "productNameEn", "productNameAr", "unitPrice", "quantity"
    )
    VALUES (
      gen_random_uuid()::text, order_id, product_row."id", product_row."nameEn",
      product_row."nameAr", round(product_row."price" * 100) / 100, (item ->> 'quantity')::integer
    );
  END LOOP;

  INSERT INTO public."Payment" (
    "id", "orderId", "method", "status", "amount", "createdAt", "updatedAt"
  )
  VALUES (
    gen_random_uuid()::text, order_id, order_payment_method::public."PaymentMethod",
    'PENDING'::public."PaymentStatus", order_total, now(), now()
  );

  RETURN jsonb_build_object(
    'order', to_jsonb(order_row),
    'items', coalesce((
      SELECT jsonb_agg(to_jsonb(order_item))
      FROM public."OrderItem" order_item WHERE order_item."orderId" = order_id
    ), '[]'::jsonb),
    'payment', (
      SELECT to_jsonb(payment_row)
      FROM public."Payment" payment_row WHERE payment_row."orderId" = order_id
    )
  );
END
$$;

CREATE OR REPLACE FUNCTION public.set_store_order_status(order_id text, next_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  order_row public."Order"%ROWTYPE;
  payment_status public."PaymentStatus";
BEGIN
  IF NOT public.has_admin_permission('ORDERS_UPDATE') THEN
    RAISE EXCEPTION 'Permission denied.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO order_row FROM public."Order" WHERE "id" = order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;

  IF NOT (
    (order_row."status" = 'PENDING_PAYMENT' AND next_status IN ('PAYMENT_FAILED', 'CANCELLED'))
    OR (order_row."status" = 'PROCESSING' AND next_status IN ('SHIPPED', 'CANCELLED'))
    OR (order_row."status" = 'SHIPPED' AND next_status = 'DELIVERED')
    OR (order_row."status" = 'PAYMENT_FAILED' AND next_status IN ('PENDING_PAYMENT', 'CANCELLED'))
  ) THEN
    RAISE EXCEPTION 'This order status transition is not allowed.';
  END IF;

  SELECT "status" INTO payment_status FROM public."Payment" WHERE "orderId" = order_row."id";
  IF next_status = 'CANCELLED' AND payment_status = 'PAID' THEN
    RAISE EXCEPTION 'Issue any required refund through Paymob before cancelling this paid order.';
  END IF;

  UPDATE public."Order"
  SET "status" = next_status::public."OrderStatus", "updatedAt" = now()
  WHERE "id" = order_row."id";

  IF next_status = 'CANCELLED' THEN
    UPDATE public."Product" product
    SET "stock" = product."stock" + order_item."quantity", "updatedAt" = now()
    FROM public."OrderItem" order_item
    WHERE order_item."orderId" = order_row."id"
      AND product."id" = order_item."productId";
  END IF;

  RETURN to_jsonb((SELECT updated FROM public."Order" updated WHERE updated."id" = order_row."id"));
END
$$;

CREATE OR REPLACE FUNCTION public.update_store_admin(
  target_user_id text,
  details jsonb,
  permissions jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor public."User"%ROWTYPE;
  target public."User"%ROWTYPE;
  requested_permission text;
BEGIN
  IF NOT public.has_admin_permission('ADMINS_UPDATE') THEN
    RAISE EXCEPTION 'Permission denied.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO actor FROM public."User" WHERE "id" = public.current_app_user_id();
  SELECT * INTO target FROM public."User" WHERE "id" = target_user_id FOR UPDATE;
  IF NOT FOUND OR target."role" <> 'ADMIN'::public."UserRole" THEN
    RAISE EXCEPTION 'Only administrator accounts can be changed here.';
  END IF;
  IF target."isPrimarySuperAdmin" THEN
    RAISE EXCEPTION 'The primary super administrator is protected.';
  END IF;

  IF permissions IS NOT NULL THEN
    IF jsonb_typeof(permissions) <> 'array' THEN RAISE EXCEPTION 'Permissions must be an array.'; END IF;
    IF actor."role" <> 'SUPER_ADMIN'::public."UserRole" THEN
      FOR requested_permission IN SELECT jsonb_array_elements_text(permissions)
      LOOP
        IF NOT public.has_admin_permission(requested_permission) THEN
          RAISE EXCEPTION 'You may only grant permissions you currently hold.' USING ERRCODE = '42501';
        END IF;
      END LOOP;
    END IF;
    DELETE FROM public."AdminGrant" WHERE "userId" = target."id";
    INSERT INTO public."AdminGrant" ("id", "userId", "permission", "createdAt")
    SELECT gen_random_uuid()::text, target."id", permission_value::public."AdminPermission", now()
    FROM jsonb_array_elements_text(permissions) permission_value;
  END IF;

  UPDATE public."User"
  SET "name" = coalesce(nullif(details ->> 'name', ''), "name"),
      "phone" = CASE WHEN details ? 'phone' THEN nullif(details ->> 'phone', '') ELSE "phone" END,
      "isActive" = CASE WHEN details ? 'isActive' THEN (details ->> 'isActive')::boolean ELSE "isActive" END,
      "updatedAt" = now()
  WHERE "id" = target."id";

  RETURN jsonb_build_object(
    'id', target."id",
    'name', coalesce(nullif(details ->> 'name', ''), target."name"),
    'email', target."email",
    'phone', CASE WHEN details ? 'phone' THEN nullif(details ->> 'phone', '') ELSE target."phone" END,
    'isActive', CASE WHEN details ? 'isActive' THEN (details ->> 'isActive')::boolean ELSE target."isActive" END
  );
END
$$;

CREATE OR REPLACE FUNCTION public.remove_store_admin(target_user_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  target public."User"%ROWTYPE;
BEGIN
  IF NOT public.has_admin_permission('ADMINS_DELETE') THEN
    RAISE EXCEPTION 'Permission denied.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO target FROM public."User" WHERE "id" = target_user_id FOR UPDATE;
  IF NOT FOUND OR target."role" <> 'ADMIN'::public."UserRole" THEN
    RAISE EXCEPTION 'Only administrator accounts can be deleted here.';
  END IF;
  IF target."isPrimarySuperAdmin" THEN
    RAISE EXCEPTION 'The primary super administrator is protected.';
  END IF;
  IF target."id" = public.current_app_user_id() THEN
    RAISE EXCEPTION 'You cannot delete your own administrator account.';
  END IF;

  DELETE FROM public."AdminGrant" WHERE "userId" = target."id";
  UPDATE public."User"
  SET "role" = 'CUSTOMER'::public."UserRole", "isActive" = false, "updatedAt" = now()
  WHERE "id" = target."id";
END
$$;

CREATE OR REPLACE FUNCTION public.settle_paymob_payment(
  merchant_order_number text,
  transaction_reference text,
  transaction_succeeded boolean,
  transaction_amount_cents bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  order_row public."Order"%ROWTYPE;
  payment_row public."Payment"%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Permission denied.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO order_row
  FROM public."Order"
  WHERE "orderNumber" = merchant_order_number
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment order was not found.'; END IF;

  SELECT * INTO payment_row
  FROM public."Payment"
  WHERE "orderId" = order_row."id"
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order payment was not found.'; END IF;

  IF order_row."paymentMethod" NOT IN ('CARD'::public."PaymentMethod", 'VODAFONE_CASH'::public."PaymentMethod")
    OR transaction_amount_cents <> round(order_row."total" * 100)::bigint THEN
    RAISE EXCEPTION 'Payment notification details do not match the order.';
  END IF;
  IF payment_row."status" = 'PAID'::public."PaymentStatus" THEN
    RETURN;
  END IF;
  IF order_row."status" <> 'PENDING_PAYMENT'::public."OrderStatus" THEN
    RAISE EXCEPTION 'This order is no longer awaiting payment.';
  END IF;

  UPDATE public."Order"
  SET "status" = CASE WHEN transaction_succeeded
      THEN 'PROCESSING'::public."OrderStatus"
      ELSE 'PAYMENT_FAILED'::public."OrderStatus" END,
      "updatedAt" = now()
  WHERE "id" = order_row."id";
  UPDATE public."Payment"
  SET "status" = CASE WHEN transaction_succeeded
      THEN 'PAID'::public."PaymentStatus"
      ELSE 'FAILED'::public."PaymentStatus" END,
      "providerRef" = transaction_reference,
      "paidAt" = CASE WHEN transaction_succeeded THEN now() ELSE NULL END,
      "updatedAt" = now()
  WHERE "id" = payment_row."id";
END
$$;

REVOKE ALL ON FUNCTION public.create_catalog_product(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.place_store_order(jsonb, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_store_order_status(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_store_admin(text, jsonb, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_store_admin(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.settle_paymob_payment(text, text, boolean, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_catalog_product(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.place_store_order(jsonb, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_store_order_status(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_store_admin(text, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_store_admin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_paymob_payment(text, text, boolean, bigint) TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('store-media', 'store-media', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

CREATE POLICY "public store media read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'store-media');
CREATE POLICY "admins upload store media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'store-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      public.has_admin_permission('PRODUCTS_CREATE')
      OR public.has_admin_permission('PRODUCTS_UPDATE')
      OR public.has_admin_permission('ABOUT_CREATE')
      OR public.has_admin_permission('ABOUT_UPDATE')
      OR public.has_admin_permission('CONTACT_UPDATE')
      OR public.has_admin_permission('SOCIAL_CREATE')
      OR public.has_admin_permission('SOCIAL_UPDATE')
    )
  );
