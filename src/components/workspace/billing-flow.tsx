"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { formatLegacyCopy } from "@/lib/i18n/legacy-format";

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, ReceiptText, UserPlus, X, Tag, ContactRound, Check, Package } from "lucide-react";
import { FormDisclosure } from "./form-disclosure";
import {useFormDialogFocus} from "./form-dialog-focus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { captureModalOrigin, modalMotionStyle, ModalPortal, type ModalMotionOrigin } from "@/components/workspace/modal-portal";
import { WALK_IN_PAYMENT_REQUIRED_MESSAGE, amountInputValue } from "@/lib/invoice-rules";
import { toast } from "@/lib/toast";

type CustomerOption = {
  id: string;
  name: string;
  phone?: string | null;
  area?: string | null;
};

type ProductOption = {
  id: string;
  name: string;
  unit?: string | null;
  stockQty: number;
  salePrice: number | string;
};

function money(value: number) {
  return `PKR ${Math.round(value || 0).toLocaleString()}`;
}

const MODAL_EXIT_MS = 380;

export function BillingFlow({ customers, products, canCreate }: { customers: CustomerOption[]; products: ProductOption[]; canCreate: boolean }) {
  const { t } = useDisplayLanguage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [modalOrigin, setModalOrigin] = useState<ModalMotionOrigin | null>(null);
  const closeTimer = useRef<number | null>(null);
  const originElementRef = useRef<Element | null>(null);
  const closeFromKeyboardRef = useRef<() => void>(() => {});
  const formPanelRef = useRef<HTMLDivElement>(null);
  useFormDialogFocus(open, formPanelRef, originElementRef);
  const [createCustomer, setCreateCustomer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerId: "",
    customerName: "",
    customerPhone: "",
    customerArea: "",
    productId: "",
    quantity: "1",
    paidAmount: "0",
    paymentMethod: "CASH",
    discount: "0",
    channel: "POS",
    notes: ""
  });

  const selectedProduct = useMemo(() => products.find((product) => product.id === form.productId), [form.productId, products]);
  const quantity = Math.max(1, Number(form.quantity || 1));
  const discount = Math.max(0, Number(form.discount || 0));
  const subtotal = selectedProduct ? Number(selectedProduct.salePrice || 0) * quantity : 0;
  const total = Math.max(0, subtotal - discount);
  const isWalkInCustomer = !createCustomer && !form.customerId;
  const paid = Math.min(Math.max(0, Number(form.paidAmount || 0)), total);
  const effectivePaid = isWalkInCustomer ? total : paid;
  const due = Math.max(0, total - effectivePaid);

  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open || !isWalkInCustomer) return;
    const paidOnSpot = amountInputValue(total);
    setForm((current) => (current.paidAmount === paidOnSpot ? current : { ...current, paidAmount: paidOnSpot }));
  }, [isWalkInCustomer, open, total]);

  function resetForm() {
    setForm({
      customerId: "",
      customerName: "",
      customerPhone: "",
      customerArea: "",
      productId: "",
      quantity: "1",
      paidAmount: "0",
      paymentMethod: "CASH",
      discount: "0",
      channel: "POS",
      notes: ""
    });
    setCreateCustomer(false);
  }

  function openFlow(event: MouseEvent<HTMLElement>) {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    originElementRef.current = event.currentTarget;
    setModalOrigin(captureModalOrigin(event.currentTarget));
    setClosing(false);
    setOpen(true);
  }

  function liveModalOrigin() {
    const element = originElementRef.current;
    if (!element?.isConnected) return null;
    const rect = element.getBoundingClientRect();
    const visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
    return visible ? captureModalOrigin(element) : null;
  }

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setMessage(null);
  }

  function close({ force = false, resetAfter = false } = {}) {
    if (loading && !force) return;
    setModalOrigin(liveModalOrigin());
    setClosing(true);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      setMessage(null);
      if (resetAfter) resetForm();
      closeTimer.current = null;
    }, MODAL_EXIT_MS);
  }
  closeFromKeyboardRef.current = () => close();

  useEffect(() => {
    if (!open) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || closing) return;
      event.preventDefault();
      closeFromKeyboardRef.current();
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [closing, open]);

  function stopWithMessage(text: string) {
    setMessage(text);
    toast.warning(text);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canCreate) return;
    if (!form.productId) {
      document.getElementById("shopiq-invoice-product")?.focus();
      stopWithMessage(t("Choose a product before creating the invoice."));
      return;
    }
    if (!selectedProduct || selectedProduct.stockQty < quantity) {
      stopWithMessage(formatLegacyCopy(t, "{0} does not have enough stock.", selectedProduct?.name || t("Selected product")));
      return;
    }
    if (createCustomer && !form.customerName.trim()) {
      stopWithMessage(t("Enter the new customer name or switch back to walk-in/select customer."));
      return;
    }
    if (due > 0 && isWalkInCustomer) {
      stopWithMessage(t(WALK_IN_PAYMENT_REQUIRED_MESSAGE));
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      let customerId = form.customerId || undefined;
      if (createCustomer) {
        const customerResponse = await fetch("/api/customers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.customerName,
            phone: form.customerPhone,
            area: form.customerArea,
            customerType: "WALK_IN_LOYALTY",
            notes: "Created during guided billing flow."
          }),
          cache: "no-store"
        });
        const customerData = await customerResponse.json().catch(() => ({}));
        if (!customerResponse.ok) throw new Error(t(customerData.error || "Unable to create customer."));
        customerId = customerData.customer?.id;
        toast.success(t("Customer created successfully."));
      }

      const invoiceResponse = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          discount,
          tax: 0,
          loyaltyDiscount: 0,
          paidAmount: effectivePaid,
          paymentMethod: form.paymentMethod,
          paymentBreakdown: effectivePaid > 0 ? { [form.paymentMethod]: effectivePaid } : undefined,
          channel: form.channel,
          notes: form.notes,
          items: [{ productId: form.productId, quantity }]
        }),
        cache: "no-store"
      });
      const invoiceData = await invoiceResponse.json().catch(() => ({}));
      if (!invoiceResponse.ok) throw new Error(t(invoiceData.error || "Unable to create invoice."));

      toast.success(t("Invoice created successfully."));
      close({ force: true, resetAfter: true });
      router.refresh();
    } catch (error: any) {
      const errorMessage = error?.message || t("Billing flow failed.");
      setMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  }

  if (!canCreate) return null;

  return (
    <>
      <Button type="button" onClick={openFlow} className="w-full sm:w-auto">
        <ReceiptText className="size-4" />{t("Create invoice")}</Button>
      {open ? (
        <ModalPortal>
        <div className="crud-modal-layer" data-state={closing ? "closing" : "open"} role="presentation">
          <button type="button" className="crud-modal-backdrop" data-state={closing ? "closing" : "open"} aria-label={t("Close billing flow")} onClick={() => close()} />
          <div ref={formPanelRef} className="crud-modal motion-modal billing-flow-modal focused-entry" data-state={closing ? "closing" : "open"} style={modalMotionStyle(modalOrigin)} role="dialog" aria-modal="true" aria-labelledby="billing-flow-title">
            <form onSubmit={submit} noValidate>
              <div className="crud-modal-heading">
                <div className="min-w-0">
                  <p id="billing-flow-title" className="text-lg font-semibold tracking-normal">{t("Create invoice")}</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("Choose an item and quantity. Walk-in sales are paid in full.","Item aur quantity chunein. Walk-in bill ki poori payment hoti hai.")}</p>
                </div>
                <Button type="button" variant="outline" size="icon" onClick={() => close()} title={t("Close billing flow")}>
                  <X className="size-4" />
                </Button>
              </div>
              {message ? <div role="alert" className="status-message mx-5 mt-4 border-destructive/20 bg-destructive/10 text-destructive">{message}</div> : null}
              <div className="crud-modal-body">
                <div className="grid gap-4">
                  <div className="sq-form-essential">
                  <h3 className="billing-flow-section-title"><Package size={17} aria-hidden="true"/>{t("Invoice item","Bill ka item")}</h3>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(6rem,1fr)]">
                    <label className="crud-field">
                        <span className="crud-field-label">{t("Product")} <i aria-hidden="true">*</i></span>
                        <select id="shopiq-invoice-product" data-form-focus required className="form-select" value={form.productId} onChange={(event) => update("productId", event.target.value)}>
                          <option value="">{t("Choose product")}</option>
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>{product.name} - {product.stockQty} {product.unit || "pcs"} {t("left")}</option>
                          ))}
                        </select>
                      </label><label className="crud-field">
                        <span className="crud-field-label">{t("Quantity")}</span>
                        <Input type="number" min={1} value={form.quantity} onChange={(event) => update("quantity", event.target.value)} />
                      </label>
                  </div>
                  </div>
                  <div className="billing-total-card" aria-live="polite" aria-atomic="true">
                    <span>{t("Total")}</span><strong>{money(total)}</strong>
                    <small>{!selectedProduct ? t("Choose an item to see the total", "Total dekhne ke liye item chunein") : isWalkInCustomer ? t("Walk-in paid on spot") : due > 0 ? formatLegacyCopy(t, "{0} due", money(due)) : t("Fully paid")}</small>
                  </div>
                  <div className="sq-form-options">
                  <h3 className="sq-form-options-heading">{t("Optional details","Extra details")}</h3>
                  <FormDisclosure icon={UserPlus} title={t("Customer","Customer")}
                    hint={createCustomer ? form.customerName || t("New customer","Naya customer") : customers.find(c=>c.id===form.customerId)?.name || t("Walk-in customer")}
                    defaultOpen={Boolean(form.customerId || createCustomer)} revealError={Boolean(message && createCustomer && !form.customerName.trim())}>
                    <div className="grid gap-3 sm:col-span-2"><div className="billing-toggle">
                      <button type="button" aria-pressed={!createCustomer} data-active={!createCustomer || undefined} onClick={() => setCreateCustomer(false)}>{!createCustomer && <Check size={15} aria-hidden="true"/>}{t("Select existing")}</button>
                      <button type="button" aria-pressed={createCustomer} data-active={createCustomer || undefined} onClick={() => setCreateCustomer(true)}>{createCustomer && <Check size={15} aria-hidden="true"/>}{t("Create new")}</button>
                    </div>
                    {createCustomer ? (
                      <div className="grid gap-3 sm:grid-cols-1">
                        <label className="crud-field ">
                          <span className="crud-field-label">{t("Customer name")} <i aria-hidden="true">*</i></span>
                          <Input value={form.customerName} onChange={(event) => update("customerName", event.target.value)} placeholder={t("Customer name")} />
                        </label>
                        <FormDisclosure icon={ContactRound} title={t("Contact details","Contact details")} defaultOpen={Boolean(form.customerPhone || form.customerArea)}><label className="crud-field">
                          <span className="crud-field-label">{t("Phone","Phone number")}</span>
                          <Input value={form.customerPhone} onChange={(event) => update("customerPhone", event.target.value)} placeholder="03xx..." inputMode="tel" />
                        </label><label className="crud-field ">
                          <span className="crud-field-label">{t("Area")}</span>
                          <Input value={form.customerArea} onChange={(event) => update("customerArea", event.target.value)} placeholder={t("Area / block")} />
                        </label></FormDisclosure>

                      </div>
                    ) : (
                      <label className="crud-field">
                        <span className="crud-field-label">{t("Customer")}</span>
                        <select className="form-select" value={form.customerId} onChange={(event) => update("customerId", event.target.value)}>
                          <option value="">{t("Walk-in customer")}</option>
                          {customers.map((customer) => (
                            <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` - ${customer.phone}` : ""}</option>
                          ))}
                        </select>
                      </label>
                    )}</div>
                  </FormDisclosure>
                  <FormDisclosure icon={CreditCard} title={t("Payment","Payment")}
                    hint={t(({CASH:"Cash",CARD:"Card",BANK_TRANSFER:"Bank transfer",JAZZCASH:"JazzCash",EASYPAISA:"EasyPaisa",CHEQUE:"Cheque",OTHER:"Other"} as Record<string,string>)[form.paymentMethod] || "Cash")}
                    defaultOpen={form.paymentMethod !== "CASH" || !isWalkInCustomer}>
                    <label className="crud-field">
                        <span className="crud-field-label">{t("Paid amount")}</span>
                        <Input
                          type="number"
                          min={0}
                          value={isWalkInCustomer ? amountInputValue(total) : form.paidAmount}
                          onChange={(event) => update("paidAmount", event.target.value)}
                          readOnly={isWalkInCustomer}
                          title={isWalkInCustomer ? t("Walk-in invoices are paid in full on spot.") : undefined}
                        />
                        {isWalkInCustomer ? <span className="text-xs leading-5 text-muted-foreground">{t("Walk-in bills are settled on spot. Select or create a customer to allow dues.")}</span> : null}
                      </label><label className="crud-field">
                        <span className="crud-field-label">{t("Payment method")}</span>
                        <select className="form-select" value={form.paymentMethod} onChange={(event) => update("paymentMethod", event.target.value)}>
                          <option value="CASH">{t("Cash")}</option>
                          <option value="BANK_TRANSFER">{t("Bank transfer")}</option>
                          <option value="CARD">{t("Card")}</option>
                          <option value="JAZZCASH">JazzCash</option>
                          <option value="EASYPAISA">EasyPaisa</option>
                          <option value="CHEQUE">{t("Cheque")}</option>
                          <option value="OTHER">{t("Other")}</option>
                        </select>
                      </label>
                  </FormDisclosure>
                  <FormDisclosure icon={Tag} title={t("Discount, channel and notes","Discount, sale type aur notes")}
                    hint={discount ? money(discount) : undefined} defaultOpen={Boolean(discount || form.notes || form.channel !== "POS")}>
                    <label className="crud-field">
                        <span className="crud-field-label">{t("Discount")}</span>
                        <Input type="number" min={0} value={form.discount} onChange={(event) => update("discount", event.target.value)} />
                      </label><label className="crud-field">
                        <span className="crud-field-label">{t("Channel")}</span>
                        <select className="form-select" value={form.channel} onChange={(event) => update("channel", event.target.value)}>
                          <option value="POS">{t("POS")}</option>
                          <option value="LOYALTY">{t("Loyalty counter")}</option>
                          <option value="B2B">{t("B2B / bulk")}</option>
                        </select>
                      </label><label className="crud-field sm:col-span-2">
                        <span className="crud-field-label">{t("Notes")}</span>
                        <Textarea value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder={t("Optional invoice note")} />
                      </label>
                  </FormDisclosure>
                  </div>
                </div>
              </div>
              <div className="crud-modal-footer">
                <Button disabled={loading}>{loading ? t("Creating invoice...") : t("Create invoice")}</Button>
                <Button type="button" variant="outline" onClick={() => close()}>{t("Cancel")}</Button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      ) : null}
    </>
  );
}
