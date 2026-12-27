import type { InventoryWarehouse } from "@/types/inventory-manager";

export const INVENTORY_WAREHOUSES: InventoryWarehouse[] = [
  {
    id: "wh-chi",
    name: "Chicago Central Hub",
    code: "CHI-01",
    location: "Chicago, IL",
  },
  {
    id: "wh-dal",
    name: "Dallas Regional Depot",
    code: "DAL-02",
    location: "Dallas, TX",
  },
  {
    id: "wh-ewr",
    name: "Newark East Port",
    code: "EWR-03",
    location: "Newark, NJ",
  },
  {
    id: "wh-sea",
    name: "Seattle Cold Annex",
    code: "SEA-04",
    location: "Seattle, WA",
  },
];
