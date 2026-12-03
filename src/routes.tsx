import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { RequireRole } from '@/features/admin/RequireRole'
import { AccountPage } from '@/features/account/AccountPage'
import { CartPage } from '@/features/cart/CartPage'
import { CataloguePage } from '@/features/catalogue/CataloguePage'
import { CheckoutPage } from '@/features/checkout/CheckoutPage'
import { HomePage } from '@/features/home/HomePage'
import { NotFoundPage } from '@/features/not-found/NotFoundPage'
import { OrderPage } from '@/features/orders/OrderPage'
import { StockPage } from '@/features/admin/stock/StockPage'
import { OrdersPage } from '@/features/admin/orders/OrdersPage'
import { ProductsPage } from '@/features/admin/products/ProductsPage'
import { ProductPage } from '@/features/product-details/ProductPage'

/**
 * Route table (requirements §1). The three customer routes are wrapped in `RequireAuth`
 * (F6); sign-in and registration stay on Keycloak's pages, so they are not routes here.
 * `AuthProvider` sits above the layout so the header can offer «Войти» / «Выйти».
 */
export const router = createBrowserRouter([
  {
    element: (
      <AuthProvider>
        <AppLayout />
      </AuthProvider>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: 'catalogue', element: <CataloguePage /> },
      { path: 'products/:id', element: <ProductPage /> },
      { path: 'cart', element: <CartPage /> },
      { path: 'checkout', element: <RequireAuth><CheckoutPage /></RequireAuth> },
      { path: 'orders/:id', element: <RequireAuth><OrderPage /></RequireAuth> },
      { path: 'account', element: <RequireAuth><AccountPage /></RequireAuth> },
      /*
       * The management panels (F10) hang under the cabinet, one URL per role, and are guarded
       * twice over: `RequireAuth` for the session, `RequireRole` for the screen it may open.
       */
      {
        path: 'account/manage/products',
        element: (
          <RequireAuth>
            <RequireRole role="PRODUCT_MANAGER">
              <ProductsPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: 'account/manage/stock',
        element: (
          <RequireAuth>
            <RequireRole role="INVENTORY_MANAGER">
              <StockPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      {
        path: 'account/manage/orders',
        element: (
          <RequireAuth>
            <RequireRole role="ORDER_MANAGER">
              <OrdersPage />
            </RequireRole>
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
