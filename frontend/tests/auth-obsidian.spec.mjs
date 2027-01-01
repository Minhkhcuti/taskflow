import { test, expect } from "@playwright/test";

test("Pull cord opens and closes glass auth, preserves state, Google entry and error feedback", async ({
  page,
}) => {
  let login,
    googleChallengeCount = 0;
  await page.addInitScript(() => localStorage.setItem("tf-theme", "dark"));
  await page.route("https://accounts.google.com/gsi/client", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `window.google = {accounts:{id:{
      initialize(config){window.taskflowGoogleConfig=config},
      renderButton(element,options){const button=document.createElement('button');button.textContent='Google test';button.style.cssText='box-sizing:border-box;width:'+options.width+'px;height:32px;padding:0;border-radius:999px';button.dataset.size=options.size;button.dataset.shape=options.shape;button.dataset.theme=options.theme;element.append(button)}
    }}}`,
    }),
  );
  await page.route("**/api/v1/**", async (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p.endsWith("/auth/options"))
      return r.fulfill({
        json: {
          emailRegistrationEnabled: true,
          passwordResetEnabled: true,
          googleClientId: "test-client",
        },
      });
    if (p.endsWith("/auth/refresh"))
      return r.fulfill({ status: 401, json: { detail: "Unauthorized" } });
    if (p.endsWith("/auth/google/challenge")) {
      googleChallengeCount++;
      return r.fulfill({ json: { nonce: "test-nonce" } });
    }
    if (p.endsWith("/auth/login")) {
      login = r.request().postDataJSON();
      return r.fulfill({ status: 401, json: { detail: "Unauthorized" } });
    }
    return r.fulfill({ status: 404, json: { detail: "Not found" } });
  });
  await page.goto("/");
  const light = page.getByRole("button", { name: "Dây kéo đèn" });
  await expect(light).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("heading", { name: "Đăng nhập TaskFlow" }),
  ).toHaveCount(0);
  expect(googleChallengeCount).toBe(0);
  await light.click();
  await expect(light).toHaveAttribute("aria-pressed", "false");
  const handle = await page.locator(".authPullHandle").boundingBox();
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2 + 65,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect(light).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("heading", { name: "Đăng nhập TaskFlow" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Google test" })).toBeVisible();
  expect(googleChallengeCount).toBeGreaterThan(0);
  const google = page.getByRole("button", { name: "Google test" });
  await expect(google).toHaveAttribute("data-shape", "pill");
  await expect(google).toHaveAttribute("data-size", "medium");
  expect(
    await page.evaluate(() => ({
      auto: window.taskflowGoogleConfig.auto_select,
      button: window.taskflowGoogleConfig.button_auto_select,
      hint: window.taskflowGoogleConfig.login_hint ?? null,
    })),
  ).toEqual({ auto: false, button: false, hint: null });
  await expect(google).toHaveAttribute("data-theme", "outline");
  expect(
    await page
      .locator(".primary")
      .evaluate((el) =>
        Boolean(
          el.compareDocumentPosition(document.querySelector(".googleHost")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ),
  ).toBeTruthy();
  // Mặc định dùng chế độ Mượt; chế độ Chi tiết bật khúc xạ viền.
  await expect(page.locator("html")).toHaveAttribute(
    "data-glass-quality",
    "smooth",
  );
  await expect(page.locator(".authOptics")).toHaveCount(0);

  await page.getByRole("button", { name: "Đổi chất lượng hiệu ứng" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-glass-quality",
    "detail",
  );
  await expect(page.locator("#tf-glass-panel feDisplacementMap")).toHaveCount(
    1,
  );
  await expect(page.locator("#tf-glass-field")).toHaveCount(0);

  await page.getByRole("button", { name: "Đổi chất lượng hiệu ứng" }).click();
  await expect(page.locator(".authOptics")).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (await page.getByRole("button", { name: "Google test" }).boundingBox())
          ?.width ?? Infinity,
    )
    .toBeGreaterThan(320);
  await expect
    .poll(async () =>
      Math.abs(
        (await google.boundingBox()).width -
          (await page.locator(".primary").boundingBox()).width,
      ),
    )
    .toBeLessThan(2);
  await expect
    .poll(async () =>
      Math.abs(
        (await google.boundingBox()).height -
          (await page.locator(".primary").boundingBox()).height,
      ),
    )
    .toBeLessThan(2);
  await expect(page.locator(".googleHost")).toHaveCSS("color-scheme", "light");
  const originalSwitchX = (await page.locator(".authModeSwitch").boundingBox())
    .x;
  const email = page.locator("[name=email]");
  const password = page.locator("[name=password]");
  await email.fill("demo@example.com");
  await password.fill("demo-password");
  await expect(light).toHaveAttribute("aria-pressed", "true");
  await light.press("Enter");
  await expect(light).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("heading", { name: "Đăng nhập TaskFlow" }),
  ).toBeHidden();
  await light.focus();
  await page.keyboard.press("Enter");
  await expect(light).toHaveAttribute("aria-pressed", "true");
  await expect(email).toHaveValue("demo@example.com");
  await expect(password).toHaveValue("demo-password");
  await page.getByRole("button", { name: "Đổi giao diện" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(google).toHaveAttribute("data-theme", "filled_black");
  await expect(password).toHaveValue("demo-password");
  await page.getByRole("button", { name: "Hiện mật khẩu" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ẩn mật khẩu" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByText("Email hoặc mật khẩu chưa đúng.")).toBeVisible();
  expect(login).toEqual({
    email: "demo@example.com",
    password: "demo-password",
  });
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Tạo tài khoản" }),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: "Google test" })).toBeVisible();
  await expect(google).toHaveAttribute("data-size", "medium");
  expect(
    await page
      .locator(".primary")
      .evaluate((el) =>
        Boolean(
          el.compareDocumentPosition(document.querySelector(".googleHost")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ),
  ).toBeTruthy();
  await expect(page.locator("[name=fullName]")).toBeVisible();
  await expect
    .poll(async () => (await page.locator(".authModeSwitch").boundingBox()).x)
    .toBeGreaterThan(originalSwitchX + 100);
  await expect
    .poll(async () =>
      Math.abs(
        (await google.boundingBox()).width -
          (await page.locator(".primary").boundingBox()).width,
      ),
    )
    .toBeLessThan(2);
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(light).toBeVisible();
  await expect(page.locator(".authModeSwitch")).toBeHidden();
  await expect(page.locator(".authMobileSwitch")).toBeVisible();
  await expect(page.locator(".authStageBrand")).toBeVisible();
  await expect
    .poll(
      async () =>
        (await page.getByRole("button", { name: "Google test" }).boundingBox())
          ?.width ?? Infinity,
    )
    .toBeLessThan(320);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Đăng nhập TaskFlow" }),
  ).toBeFocused();
  await expect(page.locator("[name=password]")).toBeVisible();
});

test("Touch: a freshly opened page hides auth and dragging the chain opens it", async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 700 },
  });
  try {
    await page.route("**/api/v1/**", async (r) => {
      const p = new URL(r.request().url()).pathname;
      if (p.endsWith("/auth/options"))
        return r.fulfill({
          json: {
            emailRegistrationEnabled: true,
            passwordResetEnabled: true,
            googleClientId: "",
          },
        });
      if (p.endsWith("/auth/refresh"))
        return r.fulfill({ status: 401, json: { detail: "Unauthorized" } });
      return r.fulfill({ status: 404, json: { detail: "Not found" } });
    });
    await page.goto("http://localhost:5173/");
    const cord = page.getByRole("button", { name: "Dây kéo đèn" });
    await expect(cord).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("[name=email]")).toHaveCount(0);
    await page.locator(".authPullHandle").tap();
    await expect(cord).toHaveAttribute("aria-expanded", "false");
    const handle=await page.locator(".authPullHandle").boundingBox();
    const x=handle.x+handle.width/2,y=handle.y+handle.height/2;
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    for(let i=1;i<=5;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+i*12}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect(cord).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("[name=email]")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  } finally {
    await page.close();
  }
});
