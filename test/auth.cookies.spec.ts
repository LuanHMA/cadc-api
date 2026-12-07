import { Test } from "@nestjs/testing"
import { ConfigService } from "@nestjs/config"
import type { Response } from "express"
import { describe, expect, it, vi } from "vitest"
import { AuthCookies } from "../src/modules/auth/auth.cookies.js"

describe("AuthCookies", () => {
    it("allows cross-site cookies in production", async () => {
        const moduleRef = await Test.createTestingModule({
            providers: [
                AuthCookies,
                {
                    provide: ConfigService,
                    useValue: {
                        get: vi.fn((key: string) => ({
                            NODE_ENV: "production",
                            JWT_ACCESS_EXPIRES_IN: 900,
                            REFRESH_TOKEN_TTL_DAYS: 7,
                        })[key]),
                    },
                },
            ],
        }).compile()
        const cookies = moduleRef.get(AuthCookies)
        const response = {
            cookie: vi.fn(),
        } as unknown as Response

        cookies.setTokens(response, { accessToken: "access", refreshToken: "refresh" })

        expect(response.cookie).toHaveBeenNthCalledWith(
            1,
            "access_token",
            "access",
            expect.objectContaining({ sameSite: "none", secure: true }),
        )
        expect(response.cookie).toHaveBeenNthCalledWith(
            2,
            "refresh_token",
            "refresh",
            expect.objectContaining({ sameSite: "none", secure: true }),
        )

        await moduleRef.close()
    })

    it("keeps strict cookies outside production", async () => {
        const moduleRef = await Test.createTestingModule({
            providers: [
                AuthCookies,
                {
                    provide: ConfigService,
                    useValue: {
                        get: vi.fn((key: string) => ({
                            NODE_ENV: "development",
                            JWT_ACCESS_EXPIRES_IN: 900,
                            REFRESH_TOKEN_TTL_DAYS: 7,
                        })[key]),
                    },
                },
            ],
        }).compile()
        const cookies = moduleRef.get(AuthCookies)
        const response = {
            cookie: vi.fn(),
        } as unknown as Response

        cookies.setTokens(response, { accessToken: "access", refreshToken: "refresh" })

        expect(response.cookie).toHaveBeenNthCalledWith(
            1,
            "access_token",
            "access",
            expect.objectContaining({ sameSite: "strict", secure: false }),
        )
        expect(response.cookie).toHaveBeenNthCalledWith(
            2,
            "refresh_token",
            "refresh",
            expect.objectContaining({ sameSite: "strict", secure: false }),
        )

        await moduleRef.close()
    })
})
